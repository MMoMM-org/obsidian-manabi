/**
 * Typed form store (SDD "User Interface & UX": field flags, derived
 * `canSubmit`; Cross-Cutting "Provenance-tracked fields + request tokens";
 * ADR-9 drafts). Provenance per field: empty → auto (derived) → user (typed).
 * Derivations write only while a field is not `user`; an async result is
 * applied only if its request token is still current. Clearing a field makes
 * it `empty` again, so the next dependency change fills it automatically.
 */

import type { Settings } from "../settings";
import type {
	ContextNote,
	FieldDef,
	FormDraft,
	FormMode,
	FormState,
	IndexReader,
	Ports,
	Problem,
	Provenance,
	Value,
} from "../types";

export type Schedule = (fn: () => void, ms: number) => () => void;

export interface FormStoreOptions {
	mode: FormMode;
	fields: FieldDef[];
	settings: Settings;
	ports: Ports;
	index: IndexReader;
	context?: ContextNote | null;
	/** Prefill or restored draft values. */
	values?: Readonly<Record<string, Value | undefined>>;
	/** Provenance of `values`; a non-empty value without one counts as `user`. */
	source?: Readonly<Record<string, Provenance>>;
	/** Kind facts (hasKanji, kanaOnly …), recomputed on every change. */
	facts?: (values: Readonly<Record<string, Value | undefined>>) => Record<string, boolean | string>;
	/** Timer for `debounceMs`, injected so the UI can use its window's timers (popout-safe). */
	schedule: Schedule;
}

export interface FieldFlags {
	source: Provenance;
	visible: boolean;
	required: boolean;
	error: Problem | null;
	/** An async derivation is in flight (never blocks submit). */
	pending: boolean;
}

export interface DraftMeta {
	specId: string;
	context: FormDraft["context"];
	targetPath?: string;
}

export interface FormStore {
	state(): FormState;
	/** User input. */
	set(id: string, value: Value | undefined): void;
	flags(id: string): FieldFlags;
	/** Problems of visible fields, warnings included. */
	errors(): Record<string, Problem>;
	canSubmit(): boolean;
	setComposing(composing: boolean): void;
	subscribe(listener: () => void): () => void;
	toDraft(meta: DraftMeta): FormDraft;
	/** Cancels debounce timers and drops in-flight results. */
	dispose(): void;
}

const PROVENANCES: readonly Provenance[] = ["empty", "auto", "user"];

export function isEmptyValue(v: Value | undefined): boolean {
	if (v === undefined) return true;
	if (typeof v === "string") return v.trim() === "";
	if (Array.isArray(v)) return v.length === 0;
	return false;
}

function sameValue(a: Value | undefined, b: Value | undefined): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

function requiredProblem(field: FieldDef): Problem {
	return { code: "required", message: `${field.label} is required`, severity: "error" };
}

export function createFormStore(opts: FormStoreOptions): FormStore {
	const { mode, settings, ports, index, schedule } = opts;
	const context = opts.context ?? null;
	const fields = new Map(opts.fields.map((f) => [f.id, f]));
	const derived = opts.fields.filter((f) => f.derive);

	const values: Record<string, Value | undefined> = {};
	const source: Record<string, Provenance> = {};
	let facts: Record<string, boolean | string> = {};
	const tokens = new Map<string, number>();
	const pending = new Set<string>();
	const cancelTimers = new Map<string, () => void>();
	const listeners = new Set<() => void>();
	let composing = false;
	let disposed = false;

	for (const f of opts.fields) {
		const v = opts.values?.[f.id];
		values[f.id] = v;
		source[f.id] = isEmptyValue(v) ? "empty" : (opts.source?.[f.id] ?? "user");
	}

	function field(id: string): FieldDef {
		const f = fields.get(id);
		if (!f) throw new Error(`Unknown form field: ${id}`);
		return f;
	}

	function snapshot(): FormState {
		return { mode, values: { ...values }, source: { ...source }, context, facts: { ...facts } };
	}

	function notify(): void {
		for (const l of listeners) l();
	}

	function refreshFacts(): void {
		facts = opts.facts ? opts.facts(values) : {};
	}

	/** Writes a derived value; returns whether the value changed. */
	function writeDerived(id: string, v: Value | undefined): boolean {
		if (source[id] === "user") return false;
		const next = isEmptyValue(v) ? undefined : v;
		const changed = !sameValue(values[id], next);
		values[id] = next;
		source[id] = next === undefined ? "empty" : "auto";
		if (changed) refreshFacts();
		return changed;
	}

	function invalidateAsync(id: string): number {
		const token = (tokens.get(id) ?? 0) + 1;
		tokens.set(id, token);
		cancelTimers.get(id)?.();
		cancelTimers.delete(id);
		pending.delete(id);
		return token;
	}

	function startAsync(f: FieldDef): void {
		const run = f.derive?.async;
		if (!run || source[f.id] === "user") return;
		const token = invalidateAsync(f.id);
		pending.add(f.id);
		const current = () => !disposed && tokens.get(f.id) === token;
		const launch = () => {
			cancelTimers.delete(f.id);
			run(snapshot(), ports).then(
				(v) => {
					if (!current()) return;
					pending.delete(f.id);
					if (writeDerived(f.id, v)) propagate([f.id]);
					notify();
				},
				() => {
					if (!current()) return;
					pending.delete(f.id);
					notify();
				},
			);
		};
		const ms = f.derive?.debounceMs;
		if (ms) cancelTimers.set(f.id, schedule(launch, ms));
		else launch();
	}

	function runDerivation(f: FieldDef): boolean {
		const sync = f.derive?.sync;
		const changed = sync ? writeDerived(f.id, sync(snapshot(), settings)) : false;
		startAsync(f);
		return changed;
	}

	/** Re-derives fields depending on `changed`, cascading through auto fields. */
	function propagate(changed: string[], seed: FieldDef[] = []): void {
		const queue = [...changed];
		const runs = new Map<string, number>();
		const visit = (f: FieldDef) => {
			const n = runs.get(f.id) ?? 0;
			if (n > derived.length) return;
			runs.set(f.id, n + 1);
			if (runDerivation(f)) queue.push(f.id);
		};
		seed.forEach(visit);
		while (queue.length > 0) {
			const id = queue.shift();
			for (const f of derived) if (id !== undefined && f.derive?.deps.includes(id)) visit(f);
		}
	}

	function visible(f: FieldDef, s: FormState): boolean {
		return f.modes.includes(mode) && (f.visible?.(s) ?? true);
	}

	function flagsOf(f: FieldDef, s: FormState): FieldFlags {
		const isVisible = visible(f, s);
		const required = f.required?.(s) ?? false;
		const v = values[f.id];
		let error: Problem | null = null;
		if (isVisible) error = required && isEmptyValue(v) ? requiredProblem(f) : (f.validate?.(v, s, index) ?? null);
		return { source: source[f.id] ?? "empty", visible: isVisible, required, error, pending: pending.has(f.id) };
	}

	function errors(): Record<string, Problem> {
		const s = snapshot();
		const out: Record<string, Problem> = {};
		for (const f of opts.fields) {
			const { error } = flagsOf(f, s);
			if (error) out[f.id] = error;
		}
		return out;
	}

	refreshFacts();
	propagate([], derived);

	return {
		state: snapshot,
		set(id, value) {
			field(id);
			values[id] = value;
			const empty = isEmptyValue(value);
			source[id] = empty ? "empty" : "user";
			if (!empty) invalidateAsync(id);
			refreshFacts();
			propagate([id]);
			notify();
		},
		flags: (id) => flagsOf(field(id), snapshot()),
		errors,
		canSubmit: () => !composing && Object.values(errors()).every((p) => p.severity !== "error"),
		setComposing(next) {
			if (composing === next) return;
			composing = next;
			notify();
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		toDraft(meta) {
			const draftValues: Record<string, Value | undefined> = {};
			const draftSource: Record<string, Provenance> = {};
			for (const id of fields.keys()) {
				const v = values[id];
				if (v !== undefined) draftValues[id] = Array.isArray(v) ? [...v] : v;
				const p = source[id];
				if (p && p !== "empty") draftSource[id] = p;
			}
			return {
				v: 1,
				specId: meta.specId,
				mode,
				context: { ...meta.context },
				...(meta.targetPath !== undefined ? { targetPath: meta.targetPath } : {}),
				values: draftValues,
				source: draftSource,
			};
		},
		dispose() {
			disposed = true;
			for (const cancel of cancelTimers.values()) cancel();
			cancelTimers.clear();
			pending.clear();
			listeners.clear();
		},
	};
}

// ── Draft restore (ADR-9) ─────────────────────────────────────────────

export interface DraftExpectation {
	specId: string;
	mode: FormMode;
	targetPath?: string;
}

function isRecord(x: unknown): x is Record<string, unknown> {
	return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isValue(x: unknown): x is Value {
	if (Array.isArray(x)) return x.every((e) => typeof e === "string");
	return typeof x === "string" || typeof x === "number" || typeof x === "boolean";
}

function isOptionalString(x: unknown): boolean {
	return x === undefined || typeof x === "string";
}

/** Returns the draft if it is a v1 draft for this spec, mode and target; else null. */
export function parseDraft(raw: unknown, expect: DraftExpectation): FormDraft | null {
	if (!isRecord(raw) || raw.v !== 1) return null;
	if (raw.specId !== expect.specId || raw.mode !== expect.mode || raw.targetPath !== expect.targetPath) return null;
	const { context, values, source } = raw;
	if (!isRecord(context) || !isOptionalString(context.bookPath) || !isOptionalString(context.chapterPath)) return null;
	if (!isRecord(values) || !Object.values(values).every(isValue)) return null;
	if (!isRecord(source) || !Object.values(source).every((p) => PROVENANCES.includes(p as Provenance))) return null;
	return raw as unknown as FormDraft;
}

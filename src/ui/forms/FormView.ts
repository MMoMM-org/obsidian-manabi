/**
 * FormView (PRD Feature 2; SDD User Interface & UX, ADR-2, ADR-9,
 * Implementation Gotchas): create, edit and example-sentence forms in a
 * main-area tab with `navigation = false`, so opening other notes never
 * replaces the form. The draft lives in the view state (saved through the
 * workspace's debounced `requestSaveLayout`) and is restored only if
 * `parseDraft` accepts it; Create / Cancel detach the leaf. Commands (T5.3)
 * register the view type and call `openForm`.
 */

import { Component, ItemView, Notice, Scope, type TFile, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { parseDraft } from "../../core/form/draft";
import { errorText } from "../../core/text";
import type { ContextNote, FormDraft, KindId, Provenance, Value } from "../../core/types";
import { contextPrefill } from "../../kinds/context";
import { JAPANESE_FIELD, sentenceForm } from "../../kinds/sentence-form";
import type { NoteKind } from "../../kinds/types";
import { KANJI_NOTE_FIELD_PREFIX } from "../../kinds/vocab";
import type { OpenResult } from "../../services/NoteEditor";
import { renderBanner } from "./banners";
import { FormSession, type EditorRange, type FormFlags, type FormServices, type SessionSetup } from "./session";

export type { FormFlags, FormServices } from "./session";

export const FORM_VIEW_TYPE = "manabi-form";

export type FormTarget =
	| { mode: "create"; kind: KindId; context: ContextNote | null; prefill?: Record<string, Value> }
	| { mode: "edit"; path: string }
	| ({ mode: "sentence"; path: string; text: string } & EditorRange);

export interface FormViewState {
	target: FormTarget;
	draft?: unknown;
}

/** Japanese form names under the headings (mockups/index.html). */
const JAPANESE_NAMES: Record<KindId, string> = {
	vocab: "新しい語彙",
	kanji: "新しい漢字",
	grammar: "新しい文法",
	collection: "新しい語彙集",
	note: "ノート",
	book: "新しい本",
	chapter: "新しい章",
	exercise: "練習",
};

/** The kind the edit commands open (only vocab notes are editable, T5.3). */
const EDIT_KIND: KindId = "vocab";
const LOADING = "Loading index…";

function isRecord(x: unknown): x is Record<string, unknown> {
	return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isTarget(x: unknown): x is FormTarget {
	if (!isRecord(x)) return false;
	if (x.mode === "create") return typeof x.kind === "string";
	if (x.mode === "edit") return typeof x.path === "string";
	return x.mode === "sentence" && typeof x.path === "string" && typeof x.text === "string" && isRecord(x.from) && isRecord(x.to);
}

function parseViewState(raw: unknown): FormViewState | null {
	if (!isRecord(raw) || !isTarget(raw.target)) return null;
	return { target: raw.target, draft: raw.draft };
}

function targetKey(t: FormTarget): string {
	return JSON.stringify(t);
}

export class FormView extends ItemView {
	navigation = false;
	private viewState: FormViewState | null = null;
	private session: FormSession | null = null;
	private sessionOwner: Component | null = null;
	/** Counts builds, so a newer one makes older ones stale; null once the view closed, so none runs again. */
	private builds: number | null = 0;
	private ids = 0;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly services: FormServices,
	) {
		super(leaf);
		// Obsidian's keymap takes Mod+Enter before any DOM listener (live 1.15.0, 2026-11-12), so the
		// submit shortcut is registered on the view's scope and decided by the form's keyboard guard.
		this.scope = new Scope(this.app.scope);
		// Keymap convention: returning false cancels the event (the form submitted); undefined leaves it alone,
		// so while an IME composes or outside the form Obsidian treats the key as usual.
		this.scope.register(["Mod"], "Enter", (evt) => (this.session?.handleShortcut(evt) === true ? false : undefined));
	}

	getViewType(): string {
		return FORM_VIEW_TYPE;
	}

	getDisplayText(): string {
		return this.session?.title ?? "Manabi form";
	}

	getIcon(): string {
		return "file-plus";
	}

	/** The open form's target, null before the state arrives. */
	target(): FormTarget | null {
		return this.viewState?.target ?? null;
	}

	/** The view-owned flags (SDD Interaction Design: State), null before the form is built. */
	formFlags(): FormFlags | null {
		return this.session?.flags() ?? null;
	}

	getState(): Record<string, unknown> {
		if (this.viewState === null) return {};
		const draft = this.session?.draft() ?? this.viewState.draft;
		return draft === undefined ? { target: this.viewState.target } : { target: this.viewState.target, draft };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		await super.setState(state, result);
		const next = parseViewState(state);
		if (next === null) return;
		if (this.session !== null && this.viewState !== null && targetKey(this.viewState.target) === targetKey(next.target)) return;
		this.viewState = next;
		await this.build(next.draft);
	}

	async onClose(): Promise<void> {
		this.shutDown();
	}

	onunload(): void {
		this.shutDown();
	}

	/** Ends the form for good: the running build goes stale, no other starts, the session is disposed. */
	private shutDown(): void {
		this.builds = null;
		this.disposeSession();
	}

	private disposeSession(): void {
		this.session?.dispose();
		this.session = null;
		if (this.sessionOwner) this.removeChild(this.sessionOwner);
		this.sessionOwner = null;
	}

	private async build(draft: unknown): Promise<void> {
		if (this.builds === null) return;
		const run = ++this.builds;
		const target = this.viewState?.target;
		if (target === undefined) return;
		this.disposeSession();
		const current = () => run === this.builds;
		const setup = await prepare(this.services, target, draft, { current, loading: () => current() && this.showLoading() });
		if (!current()) return;
		if (setup === null) return this.leaf.detach();
		this.sessionOwner = this.addChild(new Component());
		this.session = new FormSession(this.host(this.sessionOwner), this.services, setup);
		this.session.focusFirst();
	}

	private host(owner: Component): ConstructorParameters<typeof FormSession>[0] {
		return {
			owner,
			contentEl: this.contentEl,
			close: () => this.leaf.detach(),
			saveLayout: () => void this.app.workspace.requestSaveLayout(),
			reload: () => void this.build(undefined),
			nextId: () => `mnb-form-${++this.ids}`,
		};
	}

	private showLoading(): void {
		this.contentEl.empty();
		this.contentEl.addClass("mnb-form-view");
		renderBanner(this.contentEl.createDiv({ cls: "mnb-form mnb-banners" }), { tone: "info", message: LOADING });
	}
}

// ── Opening ────────────────────────────────────────────────────────────

/**
 * Opens a form in a new main-area tab. An edit form reuses the tab already
 * editing the same note, and opens nothing (Notice) when the note cannot be
 * edited. Returns the view, or null when no form opened.
 */
export async function openForm(services: FormServices, target: FormTarget): Promise<FormView | null> {
	const { workspace } = services.app;
	if (target.mode === "edit") {
		const existing = editLeafFor(services, target.path);
		if (existing !== null) {
			await existing.loadIfDeferred();
			await workspace.revealLeaf(existing);
			workspace.setActiveLeaf(existing, { focus: true });
			return existing.view instanceof FormView ? existing.view : null;
		}
		if (!(await canOpenEdit(services, target.path))) return null;
	}
	const leaf = workspace.getLeaf("tab");
	await leaf.setViewState({ type: FORM_VIEW_TYPE, state: { target }, active: true });
	return leaf.view instanceof FormView ? leaf.view : null;
}

function editLeafFor(services: FormServices, path: string): WorkspaceLeaf | null {
	const leaves = services.app.workspace.getLeavesOfType(FORM_VIEW_TYPE);
	return (
		leaves.find((leaf) => {
			const target = leaf.view instanceof FormView ? leaf.view.target() : parseViewState(leaf.getViewState().state)?.target;
			return target?.mode === "edit" && target.path === path;
		}) ?? null
	);
}

/** While the index builds the view waits and checks itself; once ready a failing `open` stops here. */
async function canOpenEdit(services: FormServices, path: string): Promise<boolean> {
	if (services.index.state !== "ready") return true;
	return (await openNote(services, path)) !== null;
}

async function openNote(services: FormServices, path: string): Promise<OpenResult | null> {
	const file: TFile | null = services.app.vault.getFileByPath(path);
	try {
		if (file === null) throw new Error("the note no longer exists");
		return await services.editor.open(file);
	} catch (e) {
		new Notice(`Cannot edit “${path}”: ${errorText(e)}`);
		return null;
	}
}

// ── Preparing a session ────────────────────────────────────────────────

interface Base {
	setup: Omit<SessionSetup, "values" | "source" | "dynamic" | "restoreFailed">;
	values: Record<string, Value | undefined>;
	source: Record<string, Provenance>;
}

/** A form build waiting for the index: `loading` shows Loading index…, `current` tells whether the form build still counts. */
interface IndexWait {
	loading: () => unknown;
	current: () => boolean;
}

async function prepare(services: FormServices, target: FormTarget, draft: unknown, wait: IndexWait): Promise<SessionSetup | null> {
	const base = await baseFor(services, target, wait);
	if (base === null) return null;
	if (draft === undefined) return { ...base.setup, values: base.values, source: base.source, dynamic: {}, restoreFailed: false };
	const parsed = parseDraft(draft, { specId: base.setup.spec.id, mode: base.setup.mode, ...(base.setup.targetPath !== undefined ? { targetPath: base.setup.targetPath } : {}) });
	if (parsed === null) return { ...base.setup, values: base.values, source: base.source, dynamic: {}, restoreFailed: true };
	return { ...base.setup, ...restored(parsed), restoreFailed: false };
}

function restored(draft: FormDraft): Pick<SessionSetup, "values" | "source" | "dynamic"> {
	const values: Record<string, Value | undefined> = {};
	const dynamic: Record<string, boolean> = {};
	for (const [id, v] of Object.entries(draft.values)) {
		if (id.startsWith(KANJI_NOTE_FIELD_PREFIX)) dynamic[id] = v === true;
		else values[id] = v;
	}
	return { values, source: draft.source, dynamic };
}

function baseFor(services: FormServices, target: FormTarget, wait: IndexWait): Promise<Base | null> | Base | null {
	if (target.mode === "create") return createBase(services, target);
	if (target.mode === "edit") return editBase(services, target.path, wait);
	return sentenceBase(services, target);
}

function fieldIds(kind: NoteKind): Set<string> {
	return new Set(kind.fields.map((f) => f.id));
}

function createBase(services: FormServices, target: Extract<FormTarget, { mode: "create" }>): Base | null {
	const settings = services.settings();
	const kind = services.kinds.get(target.kind, settings);
	if (kind === null) {
		new Notice(`Manabi cannot create “${target.kind}” notes.`);
		return null;
	}
	const ids = fieldIds(kind);
	const values: Record<string, Value | undefined> = {};
	const source: Record<string, Provenance> = {};
	const put = (entries: Record<string, Value>, p: Provenance) => {
		for (const [id, v] of Object.entries(entries)) if (ids.has(id)) [values[id], source[id]] = [v, p];
	};
	put(rememberedValues(kind, services), "auto");
	const context = contextPrefill(target.context);
	put(context, "auto");
	put(target.prefill ?? {}, "user");
	const locked = new Set(Object.keys(context).filter((id) => ids.has(id)));
	const heading = { title: `New ${kind.label.toLowerCase()}`, sub: JAPANESE_NAMES[kind.id] };
	return { setup: { spec: kind, kind, mode: "create", action: "create", heading, context: target.context, locked, opened: null, readOnly: false }, values, source };
}

function rememberedValues(kind: NoteKind, services: FormServices): Record<string, Value> {
	const out: Record<string, Value> = {};
	const ui = services.data().ui;
	for (const f of kind.fields) if (f.type === "segmented" && f.remember !== undefined) out[f.id] = ui[f.remember];
	return out;
}

async function editBase(services: FormServices, path: string, wait: IndexWait): Promise<Base | null> {
	if (services.index.state !== "ready" && !(await waitForIndex(services, path, wait))) return null;
	const opened = await openNote(services, path);
	if (opened === null) return null;
	const readOnly = "readOnly" in opened;
	const kind = services.kinds.get(readOnly ? EDIT_KIND : opened.kind, services.settings());
	if (kind === null) return null;
	const title = String(opened.values.title ?? "");
	return {
		setup: { spec: kind, kind, mode: "edit", action: "save", heading: { title: `Edit ${kind.label.toLowerCase()}`, sub: title }, context: null, locked: new Set(), opened: readOnly ? null : opened, readOnly, targetPath: path },
		values: { ...opened.values },
		source: {},
	};
}

/**
 * Waits for the index: true once it is ready and the form build still counts.
 * A failed index build is reported (Notice) only while the form build counts.
 */
async function waitForIndex(services: FormServices, path: string, wait: IndexWait): Promise<boolean> {
	wait.loading();
	try {
		await services.index.whenReady();
	} catch (e) {
		if (wait.current()) new Notice(`Cannot edit “${path}”: the index could not be built: ${errorText(e)}`);
		return false;
	}
	return wait.current();
}

function sentenceBase(services: FormServices, target: Extract<FormTarget, { mode: "sentence" }>): Base {
	const spec = sentenceForm(services.settings());
	return {
		setup: { spec, kind: null, mode: "create", action: "insert", heading: { title: "Add example sentence", sub: "" }, context: null, locked: new Set(), opened: null, readOnly: false, targetPath: target.path, range: { from: target.from, to: target.to } },
		values: { [JAPANESE_FIELD]: target.text },
		source: { [JAPANESE_FIELD]: "user" },
	};
}

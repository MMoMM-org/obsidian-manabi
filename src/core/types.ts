/**
 * Shared and supporting types (SDD "Internal API Changes", "Application Data
 * Models"). Used by core, kinds, services and ui; `kinds/types.ts` adds
 * NoteKind and FormSpec on top. Never imports from `kinds/` or `obsidian`.
 */

import type { ManabiData, Settings } from "./settings";

// ── Identity and values ────────────────────────────────────────────────

export type KindId = "vocab" | "kanji" | "grammar" | "collection" | "note" | "book" | "chapter" | "exercise";
export type VocabType = "verb" | "noun" | "adjective" | "adverb" | "other";
export type TemplateId = KindId | "home";
export type Value = string | number | boolean | string[];
export type Provenance = "empty" | "auto" | "user";
export type FormMode = "create" | "edit";

// ── Form ───────────────────────────────────────────────────────────────

export interface ContextNote {
	path: string;
	kind: "book" | "chapter";
	bookCode: string;
	chapterCode?: string;
	title: string;
	tags: string[];
	props: Readonly<Record<string, unknown>>;
}

export interface FormState {
	mode: FormMode;
	values: Readonly<Record<string, Value | undefined>>;
	source: Readonly<Record<string, Provenance>>;
	/** Locked book/chapter summary. */
	context: ContextNote | null;
	/** hasKanji, kanaOnly, singleKanji … */
	facts: Readonly<Record<string, boolean | string>>;
}

/** One mapping for create, edit prefill, placeholders and aliases. */
export interface Output {
	property?: string;
	tag?: (v: Value, root: string) => string[];
	alias?: boolean;
	placeholder: string;
	omitWhenEmpty?: boolean;
	system?: boolean;
}

/** A derived value writes to its field only while the field's source is not "user". */
export interface Derivation {
	deps: string[];
	/** `ix` lets a value depend on existing notes (book code, chapter number). */
	sync?: (s: FormState, settings: Settings, ix: IndexReader) => Value | undefined;
	async?: (s: FormState, ports: Ports) => Promise<Value | undefined>;
	debounceMs?: number;
	/**
	 * Edit mode: a stored value that equals what `sync` derives from the
	 * stored values is treated as derived (`auto`), so it follows its source
	 * (AC-11.7); a different value stays the user's. Off for values that must
	 * not change once written (codes, numbers). Such a `sync` should depend on
	 * `values` only: it is compared once at open, before any async result or
	 * later fact change.
	 */
	followInEdit?: boolean;
}

export interface Problem {
	code: string;
	message: string;
	severity: "error" | "warning";
}

export interface Opt {
	value: string;
	label: string;
}

export interface FieldBase {
	id: string;
	label: string;
	/** A label that follows the form state (adjective endings by class, #29); `label` where no state is at hand. */
	labelOf?: (s: FormState) => string;
	help?: string;
	modes: FormMode[];
	/** `advanced` collapses on mobile. */
	group: "main" | "forms" | "advanced";
	visible?: (s: FormState) => boolean;
	required?: (s: FormState) => boolean;
	validate?: (v: Value | undefined, s: FormState, ix: IndexReader) => Problem | null;
	derive?: Derivation;
	/** Rewrites typed text before it is stored, e.g. kana assist; not applied while composing. Must be idempotent: the view may echo the stored value back. */
	assist?: (input: string, settings: Settings) => string;
	out?: Output;
}

export type FieldDef =
	| (FieldBase & { type: "text" })
	| (FieldBase & {
			type: "textarea";
			/** "reading-rows": edited as reading | example | meaning rows (kanji readings); a plain textarea when absent. */
			widget?: "reading-rows";
	  })
	| (FieldBase & { type: "segmented"; options: Opt[]; remember?: keyof ManabiData["ui"] })
	| (FieldBase & {
			type: "combobox";
			suggest: (s: FormState, ix: IndexReader) => string[];
			allowNew: boolean;
			/** Text shown for a stored value (e.g. a label or a note title); the value itself when absent. */
			display?: (value: string, ix: IndexReader) => string;
			/** Label of the "create new" row for typed text; generic "Create new “x”" when absent. */
			newLabel?: (value: string) => string;
	  })
	/** Comma-separated variants. */
	| (FieldBase & { type: "multi" })
	| (FieldBase & { type: "toggle" })
	| (FieldBase & { type: "readonly"; compute: (s: FormState, settings: Settings) => string });

/** Persisted in the FormView's view state (ADR-9). */
export interface FormDraft {
	v: 1;
	specId: string;
	mode: FormMode;
	context: { bookPath?: string; chapterPath?: string };
	targetPath?: string;
	values: Record<string, Value | undefined>;
	source: Record<string, Provenance>;
}

export interface DupKey {
	space: "name" | "char" | "bookCode" | "chapterCode" | "collectionCode";
	value: string;
	kinds: KindId[];
}

export interface KindRequest {
	kind: KindId;
	values: Record<string, Value | undefined>;
	context: ContextNote | null;
	companions: KindRequest[];
}

export interface CreatedNote {
	path: string;
	kind: KindId;
	values: Record<string, Value | undefined>;
}

export interface FrontmatterPatch {
	path: string;
	set: Record<string, Value>;
	skipIfHandsoff: true;
}

/** A question raised by a kind hook, e.g. keep-forms. */
export interface Prompt {
	id: string;
	message: string;
	choices: Array<{ id: string; label: string }>;
}

// ── Index ──────────────────────────────────────────────────────────────

export interface NoteSummary {
	path: string;
	kind: KindId | null;
	title: string;
	mtime: number;
	handsoff: boolean;
	tags: string[];
	aliases: string[];
	/** Whitelist from the kinds' `out.property`. */
	props: Readonly<Record<string, unknown>>;
}

export type IndexDirtyFlag = "kind" | "tags" | "aliases" | "props" | "path";

export interface IndexChange {
	added: NoteSummary[];
	removed: NoteSummary[];
	changed: Array<{ old: NoteSummary; new: NoteSummary; dirty: Set<IndexDirtyFlag> }>;
}

export interface IndexFilter {
	kinds?: KindId[];
	tags?: string[];
	paths?: string[];
}

export interface VaultIndex {
	readonly state: "building" | "ready";
	get(path: string): NoteSummary | undefined;
	byKind(k: KindId): readonly NoteSummary[];
	/** Exact tag only. */
	byTag(tag: string): readonly NoteSummary[];
	/** Title + aliases, compared by `nk()` keys. */
	findByName(name: string, kinds?: KindId[]): NoteSummary[];
	bookByCode(code: string): NoteSummary | undefined;
	chapterByCode(code: string): NoteSummary | undefined;
	/** Sorted by `chapter_no`. */
	chaptersOf(bookCode: string): NoteSummary[];
	subscribe(filter: IndexFilter, cb: (c: IndexChange) => void): () => void;
}

export type IndexReader = Pick<
	VaultIndex,
	"state" | "get" | "byKind" | "byTag" | "findByName" | "bookByCode" | "chapterByCode" | "chaptersOf"
>;

// ── Integrations ───────────────────────────────────────────────────────

export type TranslateResult = { ok: true; value: string } | { ok: false; reason: "missing" | "timeout" | "error" };

export interface TranslateAdapter {
	isAvailable(): boolean;
	translate(text: string, to: string): Promise<TranslateResult>;
}

export interface Ports {
	translate: TranslateAdapter;
	settings: Settings;
}

// ── Templates ──────────────────────────────────────────────────────────

export interface PlaceholderDef {
	name: string;
	description: string;
	example: string;
	kinds: TemplateId[];
}

export interface RenderResult {
	text: string;
	warnings: string[];
}

export type TemplateStatusKind = "default" | "modified" | "update" | "missing";

export interface TemplateStatus {
	id: TemplateId;
	path: string;
	status: TemplateStatusKind;
	newerAvailable: boolean;
}

export type UpdateResult =
	| { ok: true }
	| { ok: false; reason: "modified" | "changed-during-update" | "missing"; error?: ManabiError };

export interface ValidationReport {
	entries: Array<{ id: TemplateId; ok: boolean; problems: string[] }>;
}

export interface DiffLine {
	op: "same" | "add" | "del";
	text: string;
}

// ── Romaji ─────────────────────────────────────────────────────────────

export type RomajiResult = { ok: true; value: string } | { ok: false; reason: "kanji" | "empty" | "unsupported" };

// ── Create and edit ────────────────────────────────────────────────────

export interface EditSession {
	path: string;
	/** Keys = managed property names of the kind. */
	baseline: Record<string, Value | undefined>;
	cardFront: string | null;
}

// ── Errors ─────────────────────────────────────────────────────────────

export type ErrorCode =
	| "template-yaml"
	| "template-property"
	| "path-blocked"
	| "path-invalid"
	| "write-failed"
	| "rollback-partial"
	| "conflict"
	| "handsoff"
	| "card-not-found"
	| "card-ambiguous"
	| "index-building"
	| "data-newer";

export interface ManabiError {
	code: ErrorCode;
	message: string;
	detail?: string;
}

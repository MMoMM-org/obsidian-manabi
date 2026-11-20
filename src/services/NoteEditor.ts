/**
 * NoteEditor (PRD Feature 11, AC-7.7, AC-9.4, AC-10.8, AC-10.9, AC-12.2;
 * SDD ADR-7, Error Handling). `open` reads the note from the metadata cache
 * and records a baseline of the kind's managed properties; `save` writes the
 * frontmatter in one `processFrontMatter` callback that re-checks `handsoff`
 * and diffs the managed fields against the baseline (conflict → Overwrite /
 * Reload), then renames on a title change and, only when asked, rewrites the
 * flashcard line via `vault.process`, keeping its review data. Unmanaged
 * properties and the body are never touched otherwise.
 */

import { getAllTags, normalizePath, type Editor, type FileManager, type MetadataCache, type TFile, type Vault } from "obsidian";
import type { PluginShim } from "../adapters/PluginShim";
import { cardFormat, reviewRoot, withCardTag, type CardFormat } from "../adapters/SrSettings";
import { mergeAliases } from "../core/aliases";
import { DEFAULT_SEPARATORS, planCard } from "../core/flashcard";
import { REVIEW_KINDS, reviewTags, reviewTagsIn } from "../core/review";
import { PROP, hasHandsoffTag, isHandsoffTag } from "../core/schema";
import type { Settings } from "../core/settings";
import { errorText, nfc, pathKey, sanitizeFileName, tagKey } from "../core/text";
import type { EditSession, FieldDef, KindId, ManabiError, Value } from "../core/types";
import { classify, type KindRegistry } from "../kinds/registry";
import { TITLE_FIELD } from "../kinds/shared";
import { cardLine, definedValues, kindSystemKeys, propertyValue, typedValue } from "../kinds/systemKeys";
import type { NoteKind } from "../kinds/types";

/** Form values keyed by field id. */
export type FieldValues = Record<string, Value | undefined>;

/** The slice of `App` NoteEditor uses. */
export interface EditorApp {
	vault: Pick<Vault, "process" | "getFileByPath" | "read">;
	metadataCache: Pick<MetadataCache, "getFileCache">;
	fileManager: Pick<FileManager, "processFrontMatter" | "renameFile">;
}

export interface NoteEditorDeps {
	app: EditorApp;
	kinds: Pick<KindRegistry, "get">;
	/** Spaced Repetition lookup for the card format. */
	shim: PluginShim;
	settings: () => Settings;
}

/**
 * An `EditSession` plus what the form prefills. `baseline` holds the managed
 * properties, the kind-derived `tags` and the contributed `aliases` at open.
 */
export interface OpenedNote extends EditSession {
	kind: KindId;
	values: FieldValues;
}

export type OpenResult = OpenedNote | { readOnly: "handsoff"; values: FieldValues };

export interface SaveOptions {
	/** "Overwrite" after a conflict (AC-11.6). */
	overwrite: boolean;
}

export type SaveResult = { ok: true } | { ok: false; conflict: string[] } | { ok: false; error: ManabiError };

type Frontmatter = Record<string, unknown>;
type Snapshot = Record<string, Value | undefined>;

/** What a title change means for the file. */
type RenameTarget = { kind: "keep" } | { kind: "rename"; path: string } | { kind: "refuse"; result: SaveResult };

/** Settings, card format, review root and kind of one call. */
interface Pass {
	settings: Settings;
	format: CardFormat;
	/** The review root in use; null when no valid root exists (review tags are left as they are). */
	reviewRoot: string | null;
	kind: NoteKind;
}

/** Thrown inside `processFrontMatter` to leave the note unwritten. */
class Conflict extends Error {
	constructor(readonly keys: string[]) {
		super("conflict");
	}
}

/** Thrown inside `processFrontMatter` when the note turned `handsoff` after the cache check (AC-10.9). */
class HandsoffStop extends Error {}

/** Thrown inside `vault.process` when the card line cannot be replaced. */
class CardMiss extends Error {
	constructor(readonly reason: "card-not-found" | "card-ambiguous") {
		super(reason);
	}
}

const MD = ".md";
const OK: SaveResult = { ok: true };
const CARD_NOT_UPDATED = "Properties saved; flashcard line not updated.";
const RENAME_FAILED = "Properties saved; the note could not be renamed.";
const HANDSOFF_MESSAGE = "This note is tagged handsoff. Manabi never changes it.";
const TAG_SEPARATOR = /[,\s]+/;

/** The configured separators plus Manabi's defaults: a line written with either is found. */
function knownSeparators(format: CardFormat): string[] {
	const { separators } = format;
	return [...new Set([separators.oneWay, separators.bothWays, DEFAULT_SEPARATORS.oneWay, DEFAULT_SEPARATORS.bothWays])];
}

/** The flashcard tag Manabi keeps in step with the card line; "" while flashcards are off or the tag is empty. */
function managedCardTag(pass: Pass): string {
	return pass.settings.flashcards.enabled ? pass.settings.flashcards.tag.trim() : "";
}

/** The body as the card step leaves it (the same planCard as syncCard): rewritten or added, unchanged on a miss or without a change. */
function cardBody(text: string, front: string | null, line: string | null, known: readonly string[]): string {
	if (line === null) return text;
	const plan = planCard(text, front, line, known);
	return plan.kind === "miss" ? text : plan.value;
}

/** True when a line starts with `front` and one of the separators (the card line of that front). */
function hasCardLineFor(text: string, front: string, known: readonly string[]): boolean {
	const prefixes = known.map((sep) => nfc(front) + sep);
	return text.split("\n").some((l) => prefixes.some((p) => nfc(l).startsWith(p)));
}

function failed(code: ManabiError["code"], message: string, cause?: unknown): SaveResult {
	return { ok: false, error: cause === undefined ? { code, message } : { code, message, detail: errorText(cause) } };
}

function same(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

// ── Reading values ─────────────────────────────────────────────────────

/** A frontmatter value as a form Value; anything else (objects, null) is undefined. */
function toValue(raw: unknown): Value | undefined {
	if (typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean") return raw;
	if (!Array.isArray(raw)) return undefined;
	return raw.flatMap((item: unknown) => (typeof item === "string" || typeof item === "number" ? [String(item)] : []));
}

/** `multi` lists become comma text, as the form edits them. */
function formValue(field: FieldDef, raw: unknown): Value | undefined {
	const v = toValue(raw);
	return field.type === "multi" && Array.isArray(v) ? v.join(", ") : v;
}

function stringList(raw: unknown): string[] {
	if (typeof raw === "string") return raw.split(TAG_SEPARATOR).filter((t) => t !== "");
	return Array.isArray(raw) ? raw.filter((t): t is string => typeof t === "string") : [];
}

/** Fields the edit form shows that write a property; create-only properties are never touched. */
function managedFields(kind: NoteKind): Array<{ field: FieldDef; property: string }> {
	const editable = kind.fields.filter((field) => field.modes.includes("edit"));
	return editable.flatMap((field) => (field.out?.property === undefined ? [] : [{ field, property: field.out.property }]));
}

/**
 * The option of a property-less segmented field (vocab type) whose own kind
 * tags are all on the note; tags every option shares (linker-include) do not count.
 */
function tagOption(kind: NoteKind, field: FieldDef & { type: "segmented" }, values: FieldValues, tags: readonly string[], root: string): string | undefined {
	const present = new Set(tags.map(tagKey));
	const tagsOf = field.options.map((o) => ({ value: o.value, keys: kind.kindTags({ ...values, [field.id]: o.value }, root).map(tagKey) }));
	const shared = tagsOf.reduce((acc, o) => acc.filter((k) => o.keys.includes(k)), tagsOf[0]?.keys ?? []);
	const match = tagsOf.find((o) => {
		const own = o.keys.filter((k) => !shared.includes(k));
		return own.length > 0 && own.every((k) => present.has(k));
	});
	return match?.value;
}

function readValues(kind: NoteKind, fm: Frontmatter, tags: readonly string[], title: string, root: string): FieldValues {
	const values: FieldValues = { [TITLE_FIELD]: title };
	for (const { field, property } of managedFields(kind)) values[field.id] = formValue(field, fm[property]);
	for (const field of kind.fields) {
		if (field.type === "segmented" && field.out?.property === undefined) values[field.id] = tagOption(kind, field, values, tags, root);
	}
	return values;
}

/**
 * Managed properties as written, the kind-derived tags and the contributed
 * aliases. The flashcard tag (`cardTag`) is left out: on an edit it follows
 * the card line in the body, not the form values (see `cardTagWanted`).
 * Review tags never enter it (only kind-derived tags do), so a review toggle
 * between open and save is not a conflict; they follow on save
 * (`alignReviewTags`).
 */
function snapshot(kind: NoteKind, values: FieldValues, root: string, cardTag = ""): Snapshot {
	const out: Snapshot = {};
	for (const { field, property } of managedFields(kind)) out[property] = written(field, property, values[field.id]);
	const keys = kindSystemKeys(kind, definedValues(values), root);
	const tags = listOf(keys.find((k) => k.key === PROP.tags)?.value);
	out[PROP.tags] = cardTag === "" ? tags : tags.filter((t) => tagKey(t) !== tagKey(cardTag));
	out[PROP.aliases] = keys.find((k) => k.key === PROP.aliases)?.value ?? [];
	return out;
}

function written(field: FieldDef, property: string, v: Value | undefined): Value | undefined {
	return v === undefined ? undefined : propertyValue(field, property, typedValue(property, v));
}

// ── Writing frontmatter ────────────────────────────────────────────────

/** Baseline keys whose value changed in the note since open; contributed aliases are merged, never compared. */
function conflicts(baseline: Snapshot, current: Snapshot): string[] {
	return Object.keys(baseline).filter((k) => k !== PROP.aliases && !same(baseline[k], current[k]));
}

/** `(current − stale) ∪ fresh` by tag key; kept tags stay in place. */
function mergeTags(current: readonly string[], stale: readonly string[], fresh: readonly string[]): string[] {
	const freshKeys = new Set(fresh.map(tagKey));
	const staleKeys = new Set(stale.map(tagKey).filter((k) => !freshKeys.has(k)));
	const kept = current.filter((t) => !staleKeys.has(tagKey(t)));
	const keptKeys = new Set(kept.map(tagKey));
	return [...kept, ...fresh.filter((t) => !keptKeys.has(tagKey(t)))];
}

function setIfChanged(fm: Frontmatter, key: string, next: string[], current: string[]): void {
	if (!same(next, current)) fm[key] = next;
}

/** Writes each managed property whose value differs from the note's; empty → removed or "" (template shape). */
function writeProperties(fm: Frontmatter, kind: NoteKind, next: Snapshot): void {
	for (const { field, property } of managedFields(kind)) {
		const v = next[property];
		if (same(v, written(field, property, formValue(field, fm[property])))) continue;
		if (v !== undefined) fm[property] = v;
		else if (field.out?.omitWhenEmpty === true) delete fm[property];
		else fm[property] = "";
	}
}

function listOf(v: Value | undefined): string[] {
	return Array.isArray(v) ? v : [];
}

/** One save's frontmatter change: the baseline at open and the snapshot of the form values. */
interface Edit {
	kind: NoteKind;
	root: string;
	baseline: Snapshot;
	next: Snapshot;
	/** Title at open: the contributed aliases of the note's current values are computed against it. */
	oldTitle: string;
	overwrite: boolean;
	/** The flashcard tag and whether the body has the card line after this save (then the tag is added); null: flashcards off, the tag is not touched. */
	cardTag: { tag: string; wanted: boolean } | null;
	/** The review root review tags are re-aligned under; null: review tags are not touched. */
	reviewRoot: string | null;
}

/** Applies `edit` to `fm`; throws Conflict when managed fields changed since open and `overwrite` is off (ADR-7). */
function applyEdit(fm: Frontmatter, edit: Edit): void {
	const { kind, root, baseline, next } = edit;
	const tags = stringList(fm[PROP.tags]);
	const current = snapshot(kind, readValues(kind, fm, tags, edit.oldTitle, root), root, edit.cardTag?.tag ?? "");
	const changed = conflicts(baseline, current);
	if (changed.length > 0 && !edit.overwrite) throw new Conflict(changed);
	writeProperties(fm, kind, next);
	const staleTags = [...listOf(baseline[PROP.tags]), ...listOf(current[PROP.tags])];
	const merged = alignReviewTags(mergeTags(tags, staleTags, listOf(next[PROP.tags])), edit);
	setIfChanged(fm, PROP.tags, alignCardTag(merged, edit.cardTag), tags);
	const aliases = stringList(fm[PROP.aliases]);
	setIfChanged(fm, PROP.aliases, mergeAliases(aliases, listOf(baseline[PROP.aliases]), listOf(next[PROP.aliases])), aliases);
}

/**
 * Re-derives the review tags from the merged tags (RV-5.1, RV-5.2, ADR-5):
 * a note without review tags gets none; otherwise every tag under the review
 * root, hand-made sub-tags included, is replaced by the derived set. Tags that
 * already match stay in place, so a consistent save writes nothing. Kinds
 * without review tags (book, chapter) are left alone.
 */
function alignReviewTags(tags: string[], edit: Edit): string[] {
	const root = edit.reviewRoot;
	if (root === null || !(REVIEW_KINDS as readonly KindId[]).includes(edit.kind.id)) return tags;
	const present = reviewTagsIn(tags, root);
	if (present.length === 0) return tags;
	const presentKeys = new Set(present.map(tagKey));
	const rest = tags.filter((t) => !presentKeys.has(tagKey(t)));
	const wanted = reviewTags(rest, edit.kind.id, root, edit.root);
	if (same([...presentKeys].sort(), wanted.map(tagKey).sort())) return tags;
	return [...rest, ...wanted];
}

/**
 * Adds the flashcard tag when the card line is in the body (Spaced
 * Repetition reads only tagged notes). Never removes it: the user's own
 * cards in other formats (multi-line `?`, cloze) may rely on the same tag.
 */
function alignCardTag(tags: string[], cardTag: Edit["cardTag"]): string[] {
	if (cardTag === null || !cardTag.wanted) return tags;
	return tags.some((t) => tagKey(t) === tagKey(cardTag.tag)) ? tags : [...tags, cardTag.tag];
}

/** A detached copy for a dry run; values are compared as JSON only. */
function copyOf(fm: Frontmatter): Frontmatter {
	return JSON.parse(JSON.stringify(fm)) as Frontmatter;
}

// ── Service ────────────────────────────────────────────────────────────

export class NoteEditor {
	constructor(private readonly deps: NoteEditorDeps) {}

	/** Current values from the cache (AC-11.1, AC-7.7); read-only for `handsoff` (AC-10.9). Throws for notes it cannot edit. */
	async open(file: TFile): Promise<OpenResult> {
		const cache = this.deps.app.metadataCache.getFileCache(file);
		if (cache === null) throw new Error(`“${file.path}” is not indexed yet`);
		const tags = getAllTags(cache) ?? [];
		const id = classify({ path: file.path, tags }, this.deps.settings());
		if (id === null) throw new Error(`“${file.path}” is not a Manabi note`);
		const pass = this.pass(id);
		const root = pass.settings.tagRoot;
		const values = readValues(pass.kind, cache.frontmatter ?? {}, tags, file.basename, root);
		if (tags.some(isHandsoffTag)) return { readOnly: "handsoff", values };
		const cardFront = pass.kind.flashcard?.(values, pass.settings)?.front.trim() ?? null;
		return { path: file.path, kind: id, values, baseline: snapshot(pass.kind, values, root, managedCardTag(pass)), cardFront };
	}

	/**
	 * Order: name check (path-invalid / path-blocked) → cache check (`handsoff`
	 * incl. inline tags; for a properties-only save also conflict and no-change,
	 * so nothing is written) → frontmatter (`handsoff` and conflict re-checked
	 * inside) → rename on a title change → card line when the card changed.
	 * The card line follows the form by itself (AC-11.4): when its front or
	 * back differs from the note's at open it is rewritten, or added when the
	 * note has none yet and the back is no longer empty (AC-9.5).
	 * A failed rename skips the card update: the card front keeps matching the
	 * file name, so re-opening and saving again still finds the line.
	 * The flashcard tag is decided before any write, from the body the card
	 * step will leave (planCard, the same decision the card write uses), and
	 * written with the frontmatter: one frontmatter write per save. Should the
	 * later card write or the rename fail, the tag may be on the note before
	 * its line; the tag is add-only, so that is harmless and the next save
	 * writes the line.
	 */
	async save(session: OpenedNote, values: FieldValues, opts: SaveOptions): Promise<SaveResult> {
		const pass = this.pass(session.kind);
		const file = this.deps.app.vault.getFileByPath(session.path);
		if (file === null) return failed("write-failed", `“${session.path}” no longer exists.`);
		const target = this.renameTarget(file, pass.kind, values);
		if (target.kind === "refuse") return target.result;
		const line = this.changedCardLine(session, values, pass);
		const edit = this.edit(session, values, pass, opts.overwrite, await this.cardTagWanted(file, session, values, line, pass));
		const precheck = this.precheck(file, edit, target.kind === "keep" && line === null);
		if (precheck !== null) return precheck;
		const frontmatter = await this.writeFrontmatter(file, edit);
		if (!frontmatter.ok) return frontmatter;
		const renameError = target.kind === "rename" ? await this.rename(file, target.path) : null;
		if (renameError !== null) return failed("write-failed", RENAME_FAILED + (line !== null ? " Flashcard line not updated." : ""), renameError.cause);
		return line !== null ? this.syncCard(file, session, line, pass) : OK;
	}

	/** The card line to write when the card differs from the one at open and has a back; null: leave the card line alone. */
	private changedCardLine(session: OpenedNote, values: FieldValues, pass: Pass): string | null {
		const separators = pass.format.separators;
		const next = cardLine(pass.kind, values, pass.settings, separators);
		if (next === "") return null;
		return next === cardLine(pass.kind, session.values, pass.settings, separators) ? null : next;
	}

	/** Replaces the selection (or inserts at the cursor) with `lines`, each on its own line (AC-12.2). */
	insertSentence(editor: Editor, lines: string[]): void {
		if (lines.length === 0) return;
		const from = editor.getCursor("from");
		const to = editor.getCursor("to");
		const before = editor.getLine(from.line).slice(0, from.ch).trim() === "" ? "" : "\n";
		const after = editor.getLine(to.line).slice(to.ch).trim() === "" ? "" : "\n";
		editor.replaceSelection(`${before}${lines.join("\n")}${after}`);
	}

	private pass(id: KindId): Pass {
		const base = this.deps.settings();
		const format = cardFormat(base, this.deps.shim);
		const settings = withCardTag(base, format);
		const kind = this.deps.kinds.get(id, settings);
		if (kind === null) throw new Error(`No kind registered for ${id}`);
		return { settings, format, reviewRoot: reviewRoot(base, this.deps.shim).tag, kind };
	}

	/** Keep the file, rename it to the sanitised title in its folder, or refuse an empty or taken name. */
	private renameTarget(file: TFile, kind: NoteKind, values: FieldValues): RenameTarget {
		const name = sanitizeFileName(kind.filename(values));
		if (!name.ok) return { kind: "refuse", result: failed("path-invalid", "Nothing is left of the title after removing characters not allowed in file names.") };
		if (nfc(name.value) === nfc(file.basename)) return { kind: "keep" };
		const fileName = name.value + MD;
		const parent = file.parent;
		const taken = parent?.children.some((c) => c !== file && pathKey(c.name) === pathKey(fileName)) ?? false;
		const path = parent === null || parent.isRoot() ? fileName : `${parent.path}/${fileName}`;
		if (taken) return { kind: "refuse", result: failed("path-blocked", `“${path}” already exists.`) };
		return { kind: "rename", path: normalizePath(path) };
	}

	/** Renames through the file manager so links follow; the failure, or null. */
	private async rename(file: TFile, path: string): Promise<{ cause: unknown } | null> {
		try {
			await this.deps.app.fileManager.renameFile(file, path);
			return null;
		} catch (e) {
			return { cause: e };
		}
	}

	private edit(session: OpenedNote, values: FieldValues, pass: Pass, overwrite: boolean, cardTag: Edit["cardTag"]): Edit {
		const root = pass.settings.tagRoot;
		const oldTitle = session.values[TITLE_FIELD];
		const title = typeof oldTitle === "string" ? oldTitle : "";
		return { kind: pass.kind, root, baseline: session.baseline, next: snapshot(pass.kind, values, root, cardTag?.tag ?? ""), oldTitle: title, overwrite, cardTag, reviewRoot: pass.reviewRoot };
	}

	/**
	 * Whether the body will have the card line after this save: the body as
	 * the card step will leave it (`cardBody`), searched for the card's front
	 * (and the front at open). Null while flashcards are off or have no tag.
	 */
	private async cardTagWanted(file: TFile, session: OpenedNote, values: FieldValues, line: string | null, pass: Pass): Promise<Edit["cardTag"]> {
		const tag = managedCardTag(pass);
		if (tag === "") return null;
		const known = knownSeparators(pass.format);
		const body = cardBody(await this.deps.app.vault.read(file), session.cardFront, line, known);
		const front = pass.kind.flashcard?.(values, pass.settings)?.front.trim() ?? null;
		const fronts = [front, session.cardFront].filter((f): f is string => f !== null && f !== "");
		return { tag, wanted: fronts.some((f) => hasCardLineFor(body, f, known)) };
	}

	/**
	 * Before any write: `handsoff` from all cached tags, inline ones included
	 * (AC-10.9). When only properties would change (`propertiesOnly`), a dry run
	 * on the cached frontmatter reports a conflict or returns OK for no change,
	 * so an unchanged save writes nothing (AC-11.4). Null: go on and write.
	 */
	private precheck(file: TFile, edit: Edit, propertiesOnly: boolean): SaveResult | null {
		const cache = this.deps.app.metadataCache.getFileCache(file);
		if (cache === null) return null;
		if ((getAllTags(cache) ?? []).some(isHandsoffTag)) return failed("handsoff", HANDSOFF_MESSAGE);
		if (!propertiesOnly) return null;
		const cached = cache.frontmatter ?? {};
		const dry = copyOf(cached);
		try {
			applyEdit(dry, edit);
		} catch (e) {
			if (e instanceof Conflict) return { ok: false, conflict: e.keys };
			throw e;
		}
		return same(dry, copyOf(cached)) ? OK : null;
	}

	private async writeFrontmatter(file: TFile, edit: Edit): Promise<SaveResult> {
		try {
			await this.deps.app.fileManager.processFrontMatter(file, (fm: Frontmatter) => {
				if (hasHandsoffTag(fm[PROP.tags])) throw new HandsoffStop();
				applyEdit(fm, edit);
			});
			return OK;
		} catch (e) {
			if (e instanceof Conflict) return { ok: false, conflict: e.keys };
			if (e instanceof HandsoffStop) return failed("handsoff", HANDSOFF_MESSAGE);
			return failed("write-failed", "The note could not be saved. Nothing was changed.", e);
		}
	}

	/**
	 * Rewrites the line found by the card front at open, keeping review data
	 * (AC-9.4); adds the line when the note has no card line at all (AC-9.5).
	 * A card line Manabi cannot match is never joined by a second card.
	 */
	private async syncCard(file: TFile, session: OpenedNote, line: string, pass: Pass): Promise<SaveResult> {
		const known = knownSeparators(pass.format);
		try {
			await this.deps.app.vault.process(file, (text) => {
				const plan = planCard(text, session.cardFront, line, known);
				if (plan.kind === "miss") throw new CardMiss(plan.reason);
				return plan.value;
			});
			return OK;
		} catch (e) {
			if (e instanceof CardMiss) return failed(e.reason, CARD_NOT_UPDATED);
			return failed("write-failed", CARD_NOT_UPDATED, e);
		}
	}
}

/**
 * NoteCreator (PRD AC-2.6, AC-2.8, AC-2.9, AC-4.4, AC-6.4, AC-9.1, AC-10.7,
 * AC-15.3, AC-15.5; SDD Complex Logic "NoteCreator.create", ADR-6): render
 * every note of the request, build the CreatePlan, run the preflight against
 * the live vault, then write folders → companions → primary and apply the
 * frontmatter patches. A failed write trashes what this plan created and
 * removes the folders it created while empty; pre-existing items are never
 * touched. NoteCreator derives no values of its own beyond the companions'
 * sync derivations (no romaji, no translation).
 */

import { TFile, TFolder, type FileManager, type Vault } from "obsidian";
import type { PluginShim } from "../adapters/PluginShim";
import { cardFormat, type CardFormat } from "../adapters/SrSettings";
import { buildCardLine, cardSeparator } from "../core/flashcard";
import { isEmptyValue } from "../core/form/store";
import { buildCreatePlan, type CreatePlan, type CreatePlanFile } from "../core/plan";
import { HANDSOFF_TAG, PROP } from "../core/schema";
import type { Settings } from "../core/settings";
import { TemplateError, type SystemKey } from "../core/template/engine";
import { firstFreeName, nfc, nk, sanitizeFileName, tagKey } from "../core/text";
import type { ContextNote, FrontmatterPatch, IndexReader, KindRequest, ManabiError, RenderResult, Value } from "../core/types";
import { inheritedProps, inheritedTags } from "../kinds/context";
import type { KindRegistry } from "../kinds/registry";
import type { NoteKind } from "../kinds/types";
import type { FolderRoles } from "./FolderRoles";
import { AUTO_KEYS, CARD_LINE_PLACEHOLDER, CREATED_PLACEHOLDER } from "./TemplateCatalogue";
import { PROPERTY_RULES, TemplatePathError, type TemplateStore } from "./TemplateStore";

export interface CreateOptions {
	/** "Create anyway": the primary gets ` 2`, ` 3` … when its path is taken (AC-2.6). */
	allowDuplicate: boolean;
	/** "Use default once": every template of the plan renders from the bundled default (AC-15.4). */
	useDefaultTemplateOnce: boolean;
}

export type CreateStage = "template" | "preflight" | "write";

/** `files[0]` is the primary, then the companions in write order. */
export type CreateResult =
	| { ok: true; files: TFile[]; warnings: string[] }
	| { ok: false; stage: CreateStage; error: ManabiError; leftovers: string[] };

/** The slice of `App` NoteCreator uses. */
export interface CreatorApp {
	vault: Pick<Vault, "create">;
	fileManager: Pick<FileManager, "trashFile" | "processFrontMatter">;
}

export interface NoteCreatorDeps {
	app: CreatorApp;
	folders: Pick<FolderRoles, "resolve" | "findEntry" | "findFolder" | "folderExists" | "ensureFolder" | "removeEmptyFolders">;
	templates: Pick<TemplateStore, "render">;
	kinds: Pick<KindRegistry, "get">;
	/** For `hooks.afterCreate` (chapter → book `next_chapter`). */
	index: IndexReader;
	/** Spaced Repetition lookup for the card format. */
	shim: PluginShim;
	settings: () => Settings;
	now?: () => Date;
}

/** One note of the request before it is located. */
interface Draft {
	role: CreatePlanFile["role"];
	kind: NoteKind;
	values: Record<string, Value | undefined>;
	context: ContextNote | null;
}

/** Inputs shared by every note of one `create` call. */
interface Pass {
	/** Settings with the card tag to write. */
	settings: Settings;
	format: CardFormat;
	opts: CreateOptions;
	/** `YYYY-MM-DD`. */
	created: string;
}

/** One note of the request, located and rendered. */
interface Note extends Draft {
	/** NFC folder, "" for the vault root. */
	folder: string;
	/** Sanitised file name without `.md`. */
	name: string;
	content: string;
	/** Unknown-placeholder messages of this note's template. */
	warnings: string[];
}

/** Ends `create` early with a failed result; nothing has been written yet. */
class Abort extends Error {
	constructor(
		readonly stage: Exclude<CreateStage, "write">,
		readonly error: ManabiError,
	) {
		super(error.message);
	}
}

/** Thrown inside `processFrontMatter` to leave a `handsoff` note unwritten. */
class HandsoffSkip extends Error {}

const MD = ".md";
const WHOLE_NUMBER = /^\d+$/;
const EMPTY_NAME_MESSAGE = "Nothing is left of the note name after removing characters not allowed in file names.";

function errorText(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}

function joinPath(folder: string, name: string): string {
	return folder === "" ? name : `${folder}/${name}`;
}

function splitPath(path: string): { folder: string; name: string } {
	const cut = path.lastIndexOf("/");
	return cut < 0 ? { folder: "", name: path } : { folder: path.slice(0, cut), name: path.slice(cut + 1) };
}

/** Encoding- and case-independent key for collisions (SDD Complex Logic step 3). */
function foldKey(s: string): string {
	return nfc(s).toLowerCase();
}

/** Local calendar date `YYYY-MM-DD`, the form the YAML guard leaves unquoted. */
export function isoDate(d: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Form text of a number-ruled property (`next_chapter`, `chapter_no`, `strokes`) as a number. */
function typedValue(key: string, v: Value): Value {
	if (PROPERTY_RULES[key]?.type !== "number" || typeof v !== "string" || !WHOLE_NUMBER.test(v.trim())) return v;
	return Number(v.trim());
}

/** `AUTO_KEYS` entry match; `x*` stands for every key starting with `x`. */
function isAutoKey(kind: NoteKind, key: string): boolean {
	return AUTO_KEYS[kind.id].some((k) => (k.endsWith("*") ? key.startsWith(k.slice(0, -1)) : k === key));
}

function isHandsoff(fm: Record<string, unknown>): boolean {
	const raw = fm[PROP.tags];
	const tags: unknown[] = Array.isArray(raw) ? raw : [raw];
	return tags.some((t) => typeof t === "string" && tagKey(t) === nk(HANDSOFF_TAG));
}

/** Settings whose card tag is the one to write, so the kinds' tags carry it (AC-9.2). */
function withCardTag(settings: Settings, format: CardFormat): Settings {
	return { ...settings, flashcards: { ...settings.flashcards, tag: format.tag } };
}

/** Defined values, with number-ruled form text typed. */
function definedValues(values: Record<string, Value | undefined>): Record<string, Value> {
	const out: Record<string, Value> = {};
	for (const [key, v] of Object.entries(values)) if (v !== undefined) out[key] = typedValue(key, v);
	return out;
}

/** Context tags, `created`, computed properties and banners; render adds the kind's own keys (AC-15.5). */
function contextSystemKeys(kind: NoteKind, computed: Record<string, Value>, context: ContextNote | null, pass: Pass): SystemKey[] {
	const keys: SystemKey[] = [
		{ key: PROP.tags, value: inheritedTags(kind, context, pass.settings.tagRoot) },
		{ key: PROP.created, value: pass.created },
	];
	for (const [key, value] of Object.entries(computed)) if (isAutoKey(kind, key)) keys.push({ key, value });
	for (const [key, value] of Object.entries(inheritedProps(kind, context, pass.settings))) keys.push({ key, value });
	return keys;
}

/** `<front><separator><back>` in the card format (AC-9.1, AC-9.2); "" removes the section. */
function cardLine(kind: NoteKind, values: Record<string, Value | undefined>, pass: Pass): string {
	const card = kind.flashcard?.(values, pass.settings) ?? null;
	return card === null ? "" : buildCardLine(card, cardSeparator(pass.settings.flashcards.direction, pass.format.separators));
}

export class NoteCreator {
	private readonly now: () => Date;

	constructor(private readonly deps: NoteCreatorDeps) {
		this.now = deps.now ?? (() => new Date());
	}

	async create(req: KindRequest, opts: CreateOptions): Promise<CreateResult> {
		const settings = this.deps.settings();
		const format = cardFormat(settings, this.deps.shim);
		const pass: Pass = { settings: withCardTag(settings, format), format, opts, created: isoDate(this.now()) };
		try {
			const notes = await this.renderAll(req, pass);
			this.assignNames(notes, opts.allowDuplicate);
			const plan = this.plan(notes);
			this.checkFolders(plan);
			return await this.execute(plan);
		} catch (e) {
			if (e instanceof Abort) return { ok: false, stage: e.stage, error: e.error, leftovers: [] };
			throw e;
		}
	}

	// ── Plan ───────────────────────────────────────────────────────────

	private kindOf(id: KindRequest["kind"], settings: Settings): NoteKind {
		const kind = this.deps.kinds.get(id, settings);
		if (kind === null) throw new Error(`No kind registered for ${id}`);
		return kind;
	}

	/** Companions first (one level), primary last: the plan's write order. */
	private async renderAll(req: KindRequest, pass: Pass): Promise<Note[]> {
		const notes: Note[] = [];
		for (const companion of req.companions) {
			const kind = this.kindOf(companion.kind, pass.settings);
			const values = this.settle(kind, companion, pass.settings);
			notes.push(await this.renderNote({ role: "companion", kind, values, context: companion.context }, pass));
		}
		const kind = this.kindOf(req.kind, pass.settings);
		notes.push(await this.renderNote({ role: "primary", kind, values: { ...req.values }, context: req.context }, pass));
		return notes;
	}

	/** A companion's still-empty fields get the kind's sync derivations (description from the meaning, card toggle). */
	private settle(kind: NoteKind, req: KindRequest, settings: Settings): Record<string, Value | undefined> {
		const values: Record<string, Value | undefined> = { ...req.values };
		for (const field of kind.fields) {
			const sync = field.derive?.sync;
			if (sync === undefined || !isEmptyValue(values[field.id])) continue;
			const state = { mode: "create" as const, values: { ...values }, source: {}, context: req.context, facts: {} };
			const v = sync(state, settings, this.deps.index);
			if (v !== undefined && !isEmptyValue(v)) values[field.id] = v;
		}
		return values;
	}

	/** Folder and file name are re-checked here (SDD step 1); then the template is rendered. */
	private async renderNote(draft: Draft, pass: Pass): Promise<Note> {
		const folder = this.deps.folders.resolve(draft.kind, draft.values, draft.context);
		if (!folder.ok) throw new Abort("preflight", folder.error);
		const name = sanitizeFileName(draft.kind.filename(draft.values));
		if (!name.ok) throw new Abort("preflight", { code: "path-invalid", message: EMPTY_NAME_MESSAGE });
		const { text, warnings } = await this.render(draft, pass);
		return { ...draft, folder: folder.value, name: name.value, content: text, warnings };
	}

	private async render({ kind, values, context }: Draft, pass: Pass): Promise<RenderResult> {
		const computed = kind.computed?.(values, context) ?? {};
		const callerValues = { [CREATED_PLACEHOLDER]: pass.created, [CARD_LINE_PLACEHOLDER]: cardLine(kind, values, pass) };
		const placeholders = { ...definedValues(values), ...computed, ...callerValues };
		const systemKeys = contextSystemKeys(kind, computed, context, pass);
		try {
			const result = await this.deps.templates.render(kind.id, kind, placeholders, pass.settings.tagRoot, { useDefault: pass.opts.useDefaultTemplateOnce, systemKeys });
			return { text: result.text, warnings: result.warnings.map((p) => `Template “${kind.id}” has an unknown placeholder {{${p}}}; it is left as written.`) };
		} catch (e) {
			if (e instanceof TemplateError || e instanceof TemplatePathError) throw new Abort("template", e);
			throw e;
		}
	}

	// ── Preflight ──────────────────────────────────────────────────────

	/** Live collision check per file; "Create anyway" numbers the primary only (AC-2.6). */
	private assignNames(notes: Note[], allowDuplicate: boolean): void {
		const planned = new Set<string>();
		for (const note of notes) {
			const taken = (name: string) => planned.has(foldKey(joinPath(note.folder, name + MD))) || this.exists(note.folder, name + MD);
			if (taken(note.name)) {
				if (!allowDuplicate || note.role !== "primary") throw new Abort("preflight", { code: "path-blocked", message: `“${joinPath(note.folder, note.name + MD)}” already exists.` });
				note.name = firstFreeName(note.name, taken);
			}
			planned.add(foldKey(joinPath(note.folder, note.name + MD)));
		}
	}

	/** A file or folder at the path in any encoding, or a sibling that differs only in case. */
	private exists(folder: string, fileName: string): boolean {
		const { folders } = this.deps;
		if (folders.findEntry(joinPath(folder, fileName)) !== null) return true;
		const parent = folders.findFolder(folder);
		return parent !== null && parent.children.some((c) => foldKey(c.name) === foldKey(fileName));
	}

	private plan(notes: Note[]): CreatePlan {
		const primary = notes[notes.length - 1];
		const patches: FrontmatterPatch[] = [];
		if (primary !== undefined) {
			const created = { path: joinPath(primary.folder, primary.name + MD), kind: primary.kind.id, values: primary.values };
			const patch = primary.kind.hooks?.afterCreate?.(created, primary.context, this.deps.index) ?? null;
			if (patch !== null) patches.push(patch);
		}
		const warnings = [...new Set(notes.flatMap((n) => n.warnings))];
		const files = notes.map((n) => ({ path: joinPath(n.folder, n.name + MD), content: n.content, role: n.role }));
		return buildCreatePlan({ files, patches, warnings, folderExists: this.deps.folders.folderExists });
	}

	private checkFolders(plan: CreatePlan): void {
		for (const folder of plan.folders) {
			const entry = this.deps.folders.findEntry(folder);
			if (entry !== null && !(entry instanceof TFolder)) {
				throw new Abort("preflight", { code: "path-blocked", message: `A file blocks the folder “${folder}”.` });
			}
		}
	}

	// ── Execute ────────────────────────────────────────────────────────

	private async execute(plan: CreatePlan): Promise<CreateResult> {
		const folders: TFolder[] = [];
		const files: TFile[] = [];
		try {
			const targets = await this.ensureFolders(plan.files, folders);
			for (const file of plan.files) files.push(await this.deps.app.vault.create(targets(file.path), file.content));
		} catch (e) {
			return this.rollback(files, folders, e);
		}
		const warnings = [...plan.warnings, ...(await this.applyPatches(plan.patches))];
		const primary = files[files.length - 1];
		return { ok: true, files: primary === undefined ? files : [primary, ...files.slice(0, -1)], warnings };
	}

	/** Creates the files' folders parent → child; returns the on-disk path for a planned file path. */
	private async ensureFolders(files: readonly CreatePlanFile[], created: TFolder[]): Promise<(path: string) => string> {
		const onDisk = new Map<string, TFolder>();
		for (const { path } of files) {
			const { folder } = splitPath(path);
			if (!onDisk.has(folder)) onDisk.set(folder, await this.deps.folders.ensureFolder(folder, created));
		}
		return (path) => {
			const { folder, name } = splitPath(path);
			const target = onDisk.get(folder);
			return target === undefined || target.isRoot() ? name : `${target.path}/${name}`;
		};
	}

	/** Trashes this plan's files in reverse, then its empty folders; whatever stays is a leftover. */
	private async rollback(files: readonly TFile[], folders: readonly TFolder[], cause: unknown): Promise<CreateResult> {
		const leftovers: string[] = [];
		for (const file of [...files].reverse()) {
			try {
				await this.deps.app.fileManager.trashFile(file);
			} catch {
				leftovers.push(file.path);
			}
		}
		leftovers.push(...(await this.deps.folders.removeEmptyFolders(folders)).map((f) => f.path));
		const error: ManabiError =
			leftovers.length === 0
				? { code: "write-failed", message: "The note could not be created. Nothing was changed.", detail: errorText(cause) }
				: { code: "rollback-partial", message: "The note could not be created, and some items could not be removed.", detail: errorText(cause) };
		return { ok: false, stage: "write", error, leftovers };
	}

	/** Patches never undo the created notes: a vanished or `handsoff` target is skipped, a failure is a warning. */
	private async applyPatches(patches: readonly FrontmatterPatch[]): Promise<string[]> {
		const warnings: string[] = [];
		for (const patch of patches) {
			const file = this.deps.folders.findEntry(patch.path);
			if (!(file instanceof TFile)) continue;
			try {
				await this.deps.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
					if (isHandsoff(fm)) throw new HandsoffSkip();
					Object.assign(fm, patch.set);
				});
			} catch (e) {
				if (!(e instanceof HandsoffSkip)) warnings.push(`Could not update ${Object.keys(patch.set).join(", ")} in “${patch.path}”: ${errorText(e)}`);
			}
		}
		return warnings;
	}
}

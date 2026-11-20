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
import { cardFormat, reviewRoot, withCardTag, type CardFormat } from "../adapters/SrSettings";
import { isEmptyValue } from "../core/form/store";
import { isReviewKind, reviewTags } from "../core/review";
import { buildCreatePlan, joinPath, splitPath, type CreatePlan, type CreatePlanFile } from "../core/plan";
import { PROP, hasHandsoffTag } from "../core/schema";
import type { Settings } from "../core/settings";
import { TemplateError, type SystemKey } from "../core/template/engine";
import { errorText, firstFreeName, isoDate, pathKey, sanitizeFileName } from "../core/text";
import type { ContextNote, FrontmatterPatch, IndexReader, KindRequest, ManabiError, RenderResult, Value } from "../core/types";
import type { KindRegistry } from "../kinds/registry";
import { cardLine, contextSystemKeys, definedValues, kindSystemKeys } from "../kinds/systemKeys";
import type { NoteKind } from "../kinds/types";
import type { FolderRoles } from "./FolderRoles";
import { AUTO_KEYS, CARD_LINE_PLACEHOLDER, CREATED_PLACEHOLDER } from "./TemplateCatalogue";
import { TemplatePathError, type TemplateStore } from "./TemplateStore";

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
	/** Review root for the review tags; null writes none (spec 002 RV-1.5). */
	reviewRootTag: string | null;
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

/** A request names a kind the registry does not have: a caller bug, rethrown. */
class UnknownKindError extends Error {}

/** Thrown inside `processFrontMatter` to leave a `handsoff` note unwritten. */
class HandsoffSkip extends Error {}

const MD = ".md";
const EMPTY_NAME_MESSAGE = "Nothing is left of the note name after removing characters not allowed in file names.";
const PREPARE_MESSAGE = "The note could not be prepared from its template. Nothing was written.";

/**
 * Anything thrown before the first write: an Abort keeps its stage; a template
 * error, an unreadable template or a throwing kind callback becomes stage
 * `template` (the form offers "Open template" / "Use default once"). An
 * unknown kind is a caller bug and is rethrown.
 */
function prepareFailure(e: unknown): CreateResult {
	if (e instanceof UnknownKindError) throw e;
	if (e instanceof Abort) return { ok: false, stage: e.stage, error: e.error, leftovers: [] };
	if (e instanceof TemplateError || e instanceof TemplatePathError) return { ok: false, stage: "template", error: e, leftovers: [] };
	return { ok: false, stage: "template", error: { code: "template-yaml", message: PREPARE_MESSAGE, detail: errorText(e) }, leftovers: [] };
}

/**
 * The review `tags` key (spec 002 RV-1.1, RV-1.2, RV-1.3, RV-1.6): derived
 * from the kind and context tags the engine writes, while reviews and the
 * kind are on and a review root exists. The engine merges and deduplicates it.
 */
function reviewKeys(kind: NoteKind, keys: readonly SystemKey[], pass: Pass): SystemKey[] {
	const { reviews, tagRoot } = pass.settings;
	if (pass.reviewRootTag === null || !reviews.enabled || !isReviewKind(kind.id) || !reviews.kinds[kind.id]) return [];
	const tags = keys.flatMap(({ key, value }) => (key === PROP.tags && Array.isArray(value) ? value : []));
	const review = reviewTags(tags, kind.id, pass.reviewRootTag, tagRoot);
	return review.length === 0 ? [] : [{ key: PROP.tags, value: review }];
}

export class NoteCreator {
	private readonly now: () => Date;

	constructor(private readonly deps: NoteCreatorDeps) {
		this.now = deps.now ?? (() => new Date());
	}

	async create(req: KindRequest, opts: CreateOptions): Promise<CreateResult> {
		const settings = this.deps.settings();
		const format = cardFormat(settings, this.deps.shim);
		const reviewRootTag = reviewRoot(settings, this.deps.shim).tag;
		const pass: Pass = { settings: withCardTag(settings, format), format, reviewRootTag, opts, created: isoDate(this.now()) };
		let plan: CreatePlan;
		try {
			const notes = await this.renderAll(req, pass);
			this.assignNames(notes, opts.allowDuplicate);
			plan = this.plan(notes);
			this.checkFolders(plan);
		} catch (e) {
			return prepareFailure(e);
		}
		return this.execute(plan);
	}

	// ── Plan ───────────────────────────────────────────────────────────

	private kindOf(id: KindRequest["kind"], settings: Settings): NoteKind {
		const kind = this.deps.kinds.get(id, settings);
		if (kind === null) throw new UnknownKindError(`No kind registered for ${id}`);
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
		const card = cardLine(kind, values, pass.settings, pass.format.separators);
		const placeholders = { ...definedValues(values), ...computed, [CREATED_PLACEHOLDER]: pass.created, [CARD_LINE_PLACEHOLDER]: card };
		const { settings, created } = pass;
		const contextKeys = contextSystemKeys(kind, { computed, context, settings, created, autoKeys: AUTO_KEYS[kind.id] });
		// Same arguments as `templates.render` below passes, so the review tags derive from the tags actually written.
		const systemKeys = [...contextKeys, ...reviewKeys(kind, [...kindSystemKeys(kind, placeholders, settings.tagRoot), ...contextKeys], pass)];
		const result = await this.deps.templates.render(kind.id, kind, placeholders, settings.tagRoot, { useDefault: pass.opts.useDefaultTemplateOnce, systemKeys });
		return { text: result.text, warnings: result.warnings.map((p) => `Template “${kind.id}” has an unknown placeholder {{${p}}}; it is left as written.`) };
	}

	// ── Preflight ──────────────────────────────────────────────────────

	/** Live collision check per file; "Create anyway" numbers the primary only (AC-2.6). */
	private assignNames(notes: Note[], allowDuplicate: boolean): void {
		const planned = new Set<string>();
		for (const note of notes) {
			const taken = (name: string) => planned.has(pathKey(joinPath(note.folder, name + MD))) || this.exists(note.folder, name + MD);
			if (taken(note.name)) {
				if (!allowDuplicate || note.role !== "primary") throw new Abort("preflight", { code: "path-blocked", message: `“${joinPath(note.folder, note.name + MD)}” already exists.` });
				note.name = firstFreeName(note.name, taken);
			}
			planned.add(pathKey(joinPath(note.folder, note.name + MD)));
		}
	}

	/** A file or folder at the path in any encoding, or a sibling that differs only in case. */
	private exists(folder: string, fileName: string): boolean {
		const { folders } = this.deps;
		if (folders.findEntry(joinPath(folder, fileName)) !== null) return true;
		const parent = folders.findFolder(folder);
		return parent !== null && parent.children.some((c) => pathKey(c.name) === pathKey(fileName));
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
					if (hasHandsoffTag(fm[PROP.tags])) throw new HandsoffSkip();
					Object.assign(fm, patch.set);
				});
			} catch (e) {
				if (!(e instanceof HandsoffSkip)) warnings.push(`Could not update ${Object.keys(patch.set).join(", ")} in “${patch.path}”: ${errorText(e)}`);
			}
		}
		return warnings;
	}
}

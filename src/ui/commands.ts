/**
 * Commands, menus and the ribbon icon (SDD Internal API Changes, commands
 * table; User Interface & UX, entry points; PRD Features 2, 12, 19, 21, 22).
 * Ids carry no plugin id and no command has a default hotkey. Everything
 * runs on injected services, so T7.1 only calls the `register*` functions
 * from `onload` and `RibbonHandle.sync()` after the settings change.
 */

import { MarkdownView, Notice, TFile, TFolder, type Editor, type EditorPosition, type MarkdownFileInfo, type Plugin } from "obsidian";
import { HOME_NOTE_NAME } from "../core/init";
import { isSingleKanji } from "../core/kana";
import { joinPath, splitPath } from "../core/plan";
import { isReviewKind } from "../core/review";
import { KIND_IDS } from "../core/schema";
import type { FolderRole } from "../core/settings";
import { errorText, pathKey } from "../core/text";
import type { ContextNote, KindId, TemplateId, Value } from "../core/types";
import { NOTE_FOLDER_FIELD } from "../kinds/note";
import type { FolderRoles } from "../services/FolderRoles";
import type { ReviewTagToggle } from "../services/ReviewTagToggle";
import { TEMPLATE_IDS } from "../services/TemplateCatalogue";
import type { TemplateStore } from "../services/TemplateStore";
import { openForm, type FormServices, type FormTarget } from "./forms/FormView";
import { PlaceholderPicker } from "./modals/PlaceholderPicker";
import { PLUGIN_ICON } from "./pluginIcon";
import { TypePicker } from "./modals/TypePicker";
import { validationText } from "./settings/definitions/templates";
import { openSidePanel } from "./SidePanelView";
import { contextOf } from "./views/formActions";

export interface CommandDeps {
	forms: FormServices;
	templates: Pick<TemplateStore, "validateAll" | "placeholders">;
	folders: Pick<FolderRoles, "roleOf" | "folderOf">;
	/** Adds or removes the active note's review tags (spec 002 RV-3). */
	reviewTags: Pick<ReviewTagToggle, "toggle">;
	/** Opens the set-up dialog at the preview (T7.1: `SetupModal` with `start: "preview"`). */
	initialize(): void;
	/** Opens the template update dialog (`TemplateStore.onCheckUpdates`). */
	checkTemplateUpdates(): void;
	/** True while the settings come from a newer schema and are never saved (`plugin.isReadOnly`). */
	readOnly(): boolean;
}

export interface RibbonHandle {
	/** Shows or hides the icon to match `settings.ribbon`. */
	sync(): void;
}

type CommandHost = Pick<Plugin, "app" | "addCommand">;
type MenuHost = Pick<Plugin, "app" | "registerEvent">;

const NEW_NAMES: Record<KindId, string> = {
	vocab: "New vocab",
	kanji: "New kanji",
	grammar: "New grammar",
	collection: "New collection",
	note: "New personal note",
	book: "New book",
	chapter: "New chapter",
	exercise: "New exercise",
};

/** Folder role → the type pre-selected by "New Manabi note here" (books: the book, PRD AC-2.11). */
const ROLE_KINDS: Partial<Record<FolderRole, KindId>> = {
	vocab: "vocab",
	kanji: "kanji",
	grammar: "grammar",
	collections: "collection",
	notes: "note",
	books: "book",
	exercises: "exercise",
};

const NEW_NOTE_TITLE = "New note";
const FOLDER_ITEM = "New Manabi note here";
const VOCAB_FROM_SELECTION = "Create vocab from selection";
const KANJI_FROM_SELECTION = "Create kanji from selection";
const ADD_SENTENCE = "Add example sentence";
const HOME_MISSING = "The home note does not exist yet. Run the initialize vault command.";
const SENTENCE_HEADING = /^(#{1,6})\s+example sentences\s*$/i;
const HEADING = /^(#{1,6})\s/;
const NEW_SUFFIX = /\.new$/;

// ── Opening forms ──────────────────────────────────────────────────────

function launch(services: FormServices, target: FormTarget): void {
	openForm(services, target).catch((e: unknown) => console.error("manabi: could not open the form", e));
}

/** The active book or chapter note, for types that inherit a context (PRD AC-2.7). */
function activeContext(deps: CommandDeps, kindId: KindId): ContextNote | null {
	const { app, index, kinds, settings } = deps.forms;
	const kind = kinds.get(kindId, settings());
	const file = app.workspace.getActiveFile();
	if (kind === null || !kind.context.inherit || file === null) return null;
	return contextOf(app, index, file.path);
}

/**
 * The book a "New chapter" form needs (issue #26): the active book note, or
 * the book of the active chapter note; null when neither is active.
 */
function activeBook(deps: CommandDeps): ContextNote | null {
	const { app, index } = deps.forms;
	const file = app.workspace.getActiveFile();
	const ctx = file === null ? null : contextOf(app, index, file.path);
	if (ctx === null || ctx.kind === "book") return ctx;
	const book = index.bookByCode(ctx.bookCode);
	return book === undefined ? null : contextOf(app, index, book.path);
}

function createForm(deps: CommandDeps, kind: KindId, prefill?: Record<string, Value>): void {
	launch(deps.forms, { mode: "create", kind, context: activeContext(deps, kind), ...(prefill === undefined ? {} : { prefill }) });
}

/**
 * The type picker; the chosen type opens its create form without context
 * (ribbon, folder menu, side panel). From the folder menu, `folder` fills the
 * chosen type's folder field when it has one (note: PRD AC-5.4).
 */
export function openTypePicker(deps: CommandDeps, preselect?: KindId, folder?: string): void {
	const { app, settings } = deps.forms;
	const onChoose = (kind: KindId): void => {
		const prefill = folderPrefill(deps, kind, folder);
		launch(deps.forms, { mode: "create", kind, context: null, ...(prefill === null ? {} : { prefill }) });
	};
	new TypePicker(app, { settings: settings(), onChoose, ...(preselect === undefined ? {} : { preselect }) }).open();
}

function folderPrefill(deps: CommandDeps, kindId: KindId, folder: string | undefined): Record<string, Value> | null {
	if (folder === undefined) return null;
	const kind = deps.forms.kinds.get(kindId, deps.forms.settings());
	const hasField = kind?.fields.some((f) => f.id === NOTE_FOLDER_FIELD) ?? false;
	return hasField ? { [NOTE_FOLDER_FIELD]: folder } : null;
}

function addSentenceFromEditor(deps: CommandDeps, editor: Editor, file: TFile | null): void {
	if (file === null) return;
	launch(deps.forms, { mode: "sentence", path: file.path, text: editor.getSelection(), from: editor.getCursor("from"), to: editor.getCursor("to") });
}

// ── Availability ───────────────────────────────────────────────────────

/** The trimmed one-line selection; null when nothing usable is selected. */
function selectedTitle(editor: Editor): string | null {
	const text = editor.getSelection().trim();
	return text === "" || /[\r\n]/.test(text) ? null : text;
}

function selectedKanji(editor: Editor): string | null {
	const text = editor.getSelection().trim();
	return isSingleKanji(text) ? text : null;
}

/** The active note when it is an indexed vocab note and the index is ready (`NoteEditor.open` contract). */
function activeVocab(deps: CommandDeps): string | null {
	const { app, index } = deps.forms;
	if (index.state !== "ready") return null;
	const file = app.workspace.getActiveFile();
	return file !== null && index.get(file.path)?.kind === "vocab" ? file.path : null;
}

/**
 * The active note while reviews are on, the index is ready and the note is an
 * indexed vocab, kanji, grammar or personal note (spec 002 RV-3.3, RV-3.4).
 * The per-kind review switches govern creation only.
 */
function activeReviewNote(deps: CommandDeps): TFile | null {
	const { app, index, settings } = deps.forms;
	if (!settings().reviews.enabled || index.state !== "ready") return null;
	const file = app.workspace.getActiveFile();
	const kind = file === null ? null : (index.get(file.path)?.kind ?? null);
	return kind !== null && isReviewKind(kind) ? file : null;
}

/** The template a file in the template folder holds (`vocab.md`, `vocab.new.md`); null otherwise. */
function templateIdOf(deps: CommandDeps, file: TFile | null): TemplateId | null {
	const folder = deps.folders.folderOf("templates");
	if (file === null || !folder.ok || pathKey(splitPath(file.path).folder) !== pathKey(folder.value)) return null;
	const base = file.basename.replace(NEW_SUFFIX, "");
	return TEMPLATE_IDS.find((id) => id === base) ?? null;
}

/** Runs `run` with the value when there is one; reports availability for check callbacks. */
function whenSome<T>(value: T | null, checking: boolean, run: (v: T) => void): boolean {
	if (value === null) return false;
	if (!checking) run(value);
	return true;
}

// ── Commands ───────────────────────────────────────────────────────────

export function registerCommands(plugin: CommandHost, deps: CommandDeps): void {
	registerCreateCommands(plugin, deps);
	registerEditorCommands(plugin, deps);
	registerVaultCommands(plugin, deps);
}

function registerCreateCommands(plugin: CommandHost, deps: CommandDeps): void {
	for (const kind of KIND_IDS) {
		if (kind !== "chapter") plugin.addCommand({ id: `new-${kind}`, name: NEW_NAMES[kind], callback: () => createForm(deps, kind) });
	}
	plugin.addCommand({
		id: "new-chapter",
		name: NEW_NAMES.chapter,
		checkCallback: (checking) => whenSome(activeBook(deps), checking, (context) => launch(deps.forms, { mode: "create", kind: "chapter", context })),
	});
	plugin.addCommand({ id: "new-any", name: "New note…", callback: () => openTypePicker(deps) });
	plugin.addCommand({
		id: "edit-vocab",
		name: "Edit vocab",
		checkCallback: (checking) => whenSome(activeVocab(deps), checking, (path) => launch(deps.forms, { mode: "edit", path })),
	});
}

function registerEditorCommands(plugin: CommandHost, deps: CommandDeps): void {
	plugin.addCommand({ id: "add-example-sentence", name: ADD_SENTENCE, editorCallback: (editor, ctx) => addSentenceFromEditor(deps, editor, fileOf(ctx)) });
	plugin.addCommand({
		id: "create-vocab-from-selection",
		name: VOCAB_FROM_SELECTION,
		editorCheckCallback: (checking, editor) => whenSome(selectedTitle(editor), checking, (title) => createForm(deps, "vocab", { title })),
	});
	plugin.addCommand({
		id: "create-kanji-from-selection",
		name: KANJI_FROM_SELECTION,
		editorCheckCallback: (checking, editor) => whenSome(selectedKanji(editor), checking, (title) => createForm(deps, "kanji", { title })),
	});
	plugin.addCommand({
		id: "insert-placeholder",
		name: "Insert placeholder",
		editorCheckCallback: (checking, editor, ctx) => whenSome(templateIdOf(deps, fileOf(ctx)), checking, (id) => pickPlaceholder(deps, id, editor)),
	});
}

function registerVaultCommands(plugin: CommandHost, deps: CommandDeps): void {
	plugin.addCommand({ id: "initialize-vault", name: "Initialize vault", callback: () => deps.initialize() });
	plugin.addCommand({ id: "validate-templates", name: "Validate templates", callback: () => void validate(deps) });
	plugin.addCommand({ id: "check-template-updates", name: "Check for template updates", callback: () => deps.checkTemplateUpdates() });
	plugin.addCommand({ id: "open-side-panel", name: "Open side panel", callback: () => void openSidePanel(deps.forms.app.workspace).catch(logError) });
	plugin.addCommand({ id: "open-home", name: "Open home note", callback: () => openHome(deps) });
	plugin.addCommand({
		id: "toggle-review-tag",
		name: "Toggle review tag",
		checkCallback: (checking) => whenSome(activeReviewNote(deps), checking, (file) => void toggleReviewTag(deps, file)),
	});
	// Unavailable while read-only: nothing would be saved or redrawn, so memory would drift from disk.
	plugin.addCommand({
		id: "toggle-word-type-colours",
		name: "Toggle word type colours",
		checkCallback: (checking) => {
			if (deps.readOnly()) return false;
			if (!checking) void toggleWordTypeColours(deps);
			return true;
		},
	});
}

/**
 * Flips the word type colours switch and saves (spec 006 SDD-16). `saveData`
 * is `plugin.saveSettings`, which calls `settingsChanged`, so open views redraw.
 */
async function toggleWordTypeColours(deps: CommandDeps): Promise<void> {
	const wordTypes = deps.forms.settings().linker.wordTypes;
	wordTypes.enabled = !wordTypes.enabled;
	await deps.forms.saveData().catch(logError);
}

async function toggleReviewTag(deps: CommandDeps, file: TFile): Promise<void> {
	new Notice((await deps.reviewTags.toggle(file)).message);
}

function fileOf(ctx: MarkdownView | MarkdownFileInfo): TFile | null {
	return ctx.file ?? null;
}

function logError(e: unknown): void {
	console.error("manabi:", e);
}

function pickPlaceholder(deps: CommandDeps, id: TemplateId, editor: Editor): void {
	new PlaceholderPicker(deps.forms.app, { placeholders: deps.templates.placeholders(id), onChoose: (text) => editor.replaceSelection(text) }).open();
}

async function validate(deps: CommandDeps): Promise<void> {
	try {
		new Notice(validationText(await deps.templates.validateAll()));
	} catch (e) {
		new Notice(`Templates could not be checked: ${errorText(e)}`);
	}
}

function openHome(deps: CommandDeps): void {
	const home = deps.folders.folderOf("home");
	const entry = home.ok ? deps.forms.folders.findEntry(joinPath(home.value, HOME_NOTE_NAME)) : null;
	if (!(entry instanceof TFile)) {
		new Notice(HOME_MISSING);
		return;
	}
	deps.forms.app.workspace.getLeaf(false).openFile(entry).catch(logError);
}

// ── Menus and ribbon ───────────────────────────────────────────────────

export function registerMenus(plugin: MenuHost, deps: CommandDeps): void {
	const { workspace } = plugin.app;
	plugin.registerEvent(
		workspace.on("file-menu", (menu, file) => {
			if (!(file instanceof TFolder)) return;
			const role = deps.folders.roleOf(file.path);
			const preselect = role === null ? undefined : ROLE_KINDS[role];
			// Only the notes folder and its sub-folders place a note (PRD AC-5.4).
			const folder = role === "notes" ? file.path : undefined;
			menu.addItem((item) => item.setTitle(FOLDER_ITEM).setIcon(PLUGIN_ICON).onClick(() => openTypePicker(deps, preselect, folder)));
		}),
	);
	plugin.registerEvent(
		workspace.on("editor-menu", (menu, editor, info) => {
			for (const [title, run] of selectionItems(deps, editor, fileOf(info))) menu.addItem((item) => item.setTitle(title).setIcon(PLUGIN_ICON).onClick(run));
		}),
	);
}

/** The editor menu's items for the current selection; none without a selection. */
function selectionItems(deps: CommandDeps, editor: Editor, file: TFile | null): Array<[string, () => void]> {
	if (!editor.somethingSelected()) return [];
	const items: Array<[string, () => void]> = [];
	const title = selectedTitle(editor);
	const kanji = selectedKanji(editor);
	if (title !== null) items.push([VOCAB_FROM_SELECTION, () => createForm(deps, "vocab", { title })]);
	if (kanji !== null) items.push([KANJI_FROM_SELECTION, () => createForm(deps, "kanji", { title: kanji })]);
	items.push([ADD_SENTENCE, () => addSentenceFromEditor(deps, editor, file)]);
	return items;
}

/** One ribbon icon opening the type picker while `settings.ribbon` is on (PRD AC-22.1). */
export function registerRibbon(plugin: Pick<Plugin, "addRibbonIcon">, deps: CommandDeps): RibbonHandle {
	let icon: HTMLElement | null = null;
	const sync = (): void => {
		const on = deps.forms.settings().ribbon;
		if (on && icon === null) icon = plugin.addRibbonIcon(PLUGIN_ICON, NEW_NOTE_TITLE, () => openTypePicker(deps));
		else if (on) icon?.show();
		else icon?.hide();
	};
	sync();
	return { sync };
}

// ── View action: Add example sentence ──────────────────────────────────

/**
 * `ViewActions.addExampleSentence` for the vocab card and the side panel:
 * opens the note if needed and the sentence form at the end of its
 * "Example sentences" section, or at the end of the note without one. The
 * cursor is never used: a button click leaves it anywhere.
 */
export function createAddExampleSentence(services: FormServices): (path: string) => void {
	return (path) => void addSentenceToNote(services, path).catch(logError);
}

async function addSentenceToNote(services: FormServices, path: string): Promise<void> {
	const view = await noteView(services, path);
	if (view === null || view.file === null) {
		new Notice(`Cannot open “${path}”.`);
		return;
	}
	const at = sentenceInsertPosition(view.editor);
	await openForm(services, { mode: "sentence", path: view.file.path, text: "", from: at, to: { ...at } });
}

/** The markdown view showing the note: an open (possibly deferred) leaf, else the note opened now. */
async function noteView(services: FormServices, path: string): Promise<MarkdownView | null> {
	const { workspace } = services.app;
	let leaf = workspace.getLeavesOfType("markdown").find((l) => l.getViewState().state?.file === path) ?? null;
	if (leaf !== null) await leaf.loadIfDeferred();
	else {
		const file = services.folders.findEntry(path);
		if (!(file instanceof TFile)) return null;
		leaf = workspace.getLeaf(false);
		await leaf.openFile(file);
	}
	return leaf.view instanceof MarkdownView ? leaf.view : null;
}

/** End of the last filled line of the "Example sentences" section; the note's end without that section. */
export function sentenceInsertPosition(editor: Pick<Editor, "getLine" | "lineCount">): EditorPosition {
	const lines = Array.from({ length: editor.lineCount() }, (_, i) => editor.getLine(i));
	const start = lines.findIndex((l) => SENTENCE_HEADING.test(l));
	if (start < 0) return endOf(lines, lines.length - 1);
	const end = sectionEnd(lines, start);
	let last = end - 1;
	while (last > start && (lines[last] ?? "").trim() === "") last--;
	return endOf(lines, last);
}

function endOf(lines: readonly string[], line: number): EditorPosition {
	const at = Math.max(line, 0);
	return { line: at, ch: (lines[at] ?? "").length };
}

/** Index of the next heading of the same or a higher level, or the line count. */
function sectionEnd(lines: readonly string[], start: number): number {
	const level = HEADING.exec(lines[start] ?? "")?.[1]?.length ?? 1;
	for (let i = start + 1; i < lines.length; i++) {
		const hashes = HEADING.exec(lines[i] ?? "")?.[1];
		if (hashes !== undefined && hashes.length <= level) return i;
	}
	return lines.length;
}

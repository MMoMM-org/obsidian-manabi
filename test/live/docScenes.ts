/**
 * The docs' screenshot registry (spec 004, SDD "Application Data Models"):
 * every picture the user docs show, by name (the file
 * `docs/images/<name>.png` and the `--only` key), the part of the window it
 * clips and the scene that brings a copy of the demo vault into its state.
 * The runner (test/live/docShots.ts) resets the window before each scene
 * and drains the undo steps a scene registers (`ui.onCleanup`) after it.
 *
 * Scenes never press Create: nothing is written but what a scene undoes.
 * A scene whose demo note is missing fails by name (`ui.open`). This file
 * imports the Driver as a type only, so the docs check can read the names.
 */

import { hashTemplate } from "../../src/core/template/hash";
import type { Driver, NoteMode } from "./driver";
import { SETTINGS_ROOT, lit, settingShownSnippet, templateRowsSnippet, type EditorLines, type HeadingSpan, type SettingShown } from "./page";

/**
 * What a shot clips: the whole 1200 × 800 window, the first visible match
 * of a selector, a settings section by its heading (see HeadingSpan) or
 * lines of the active editor (see EditorLines).
 */
export type Region = "window" | { selector: string } | HeadingSpan | EditorLines;

export interface DocShot {
	/** Kebab-case; the file docs/images/<name>.png. */
	name: string;
	region: Region;
	/** Window height (CSS px) for a clipped shot whose region is taller than 800; README ("window") shots never set it. */
	height?: number;
	/** Sets up the state; registers its undo steps with `ui.onCleanup`. */
	scene: (ui: Driver) => Promise<void>;
}

export function describeRegion(region: Region): string {
	if (region === "window") return "the whole window";
	if ("selector" in region) return region.selector;
	if ("editorLines" in region) return `the editor lines from "${region.editorLines.from}"`;
	return `the settings section "${region.heading}"${region.through === undefined ? "" : ` through "${region.through}"`}`;
}

// ── Demo vault paths ──────────────────────────────────────────────────

const PILLARS = "日本語の柱 - にほんごのはしら (Pillars of Japanese)";
const MATERIALS = "学習資料 - がくしゅうしりょう (Learning Materials)";
const GENKI = `${MATERIALS}/本 - ほん (Books)/Genki/Vol 1`;

/** The demo notes the scenes open (test/live-unit/docShots.test.ts checks they exist in manabi-demo/). */
export const DEMO_NOTES = {
	home: "Manabi.md",
	vocab: `${PILLARS}/語彙 - ごい (Vocabulary)/いらっしゃる.md`,
	kanji: `${PILLARS}/漢字 - かんじ (Kanji)/食.md`,
	grammar: `${PILLARS}/文法 - ぶんぽう (Grammar)/Particle - を.md`,
	collection: `${PILLARS}/語彙集 - ごいしゅう (Collections)/Name Suffixes.md`,
	personal: "個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)/Godan Verbs.md",
	book: `${GENKI}/Genki Vol 1.md`,
	chapter: `${GENKI}/GenSV1C00 - Greetings and Numbers.md`,
	exercise: `${MATERIALS}/練習 - れんしゅう (Exercises)/Marugoto/A1/MSA1C01 - Reading Hiragana.md`,
} as const;

// ── Regions ───────────────────────────────────────────────────────────

const ACTIVE_VIEW = { selector: ".workspace-leaf.mod-active .view-content" };
const DIALOG = { selector: ".modal-container .modal" };
const PROMPT = { selector: ".modal-container .prompt" };
const SIDE_PANEL = { selector: '.workspace-leaf-content[data-type="manabi-side-panel"]' };
const PROPERTIES = { selector: ".workspace-leaf.mod-active .metadata-container" };
const SETTINGS_PAGE = { selector: ".vertical-tab-content" };
/** The vocab note's Flashcard section with the paragraph above it, in the editor. */
const FLASHCARD_SECTION = { editorLines: { from: "## Flashcard", before: 2 } };

/** Window heights for settings shots taller than 800 px (the section is captured whole). */
const TALL = { display: 1150, folders: 1150, templates: 950 } as const;

// ── Steps ─────────────────────────────────────────────────────────────

/** The type picker's input placeholder (src/ui/modals/TypePicker.ts; a Unicode ellipsis; also in screenScenarios.ts). */
const TYPE_PICKER_PLACEHOLDER = "Type to filter…";
/** Time for late rendering (code blocks, the side panel, a settings page) after the wait condition holds. */
const RENDER_MS = 600;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Opens a demo note and waits for a rendered Manabi block of `language` in it (null: no block to wait for). */
async function viewNote(ui: Driver, note: string, language: string | null, mode: NoteMode = "preview"): Promise<void> {
	await ui.open(note, mode);
	if (language !== null) await ui.untilTrue(`!!document.querySelector(${lit(`.workspace-leaf.mod-active .block-language-${language}`)})`, `the ${language} block of ${note}`);
	await pause(RENDER_MS);
}

/** A form field to type: its id, the value and the input in the field (reading rows: 0 reading, 1 example, 2 meaning). */
type FormEntry = readonly [id: string, value: string, input?: number];

/** Waits for the form `what` and types `fields` (never Create). */
async function fillForm(ui: Driver, what: string, fields: readonly FormEntry[]): Promise<void> {
	await ui.untilForm((f) => "title" in f.fields, what);
	for (const [id, value, input] of fields) await ui.setField(id, value, input);
	await pause(RENDER_MS);
}

/** Opens a Manabi form by its command and types `fields`. */
async function openForm(ui: Driver, command: string, fields: readonly FormEntry[]): Promise<void> {
	await ui.command(`manabi:${command}`);
	await fillForm(ui, `the ${command} form`, fields);
}

/** The chapter form as a user opens it: the book note's "Add chapter" button (Book and the next free number filled in). */
async function newChapterOfBook(ui: Driver, title: string): Promise<void> {
	await viewNote(ui, DEMO_NOTES.book, "manabi-actions");
	await ui.click({ selector: ".workspace-leaf.mod-active .block-language-manabi-actions" }, "Add chapter");
	await fillForm(ui, "the chapter form of Genki Vol 1", [["title", title]]);
}

/**
 * The note's properties shown in the document (the demo vault hides them:
 * `propertiesInDocument: "hidden"`); the setting is restored afterwards and
 * the note opened after the change, so its view renders them.
 */
async function propertiesShown(ui: Driver, note: string): Promise<void> {
	const before = await ui.eval<string | null>(`app.vault.getConfig("propertiesInDocument") ?? null`);
	ui.onCleanup(() => ui.eval(`(() => { app.vault.setConfig("propertiesInDocument", ${lit(before ?? "visible")}); return true; })()`));
	await ui.eval(`(() => { app.vault.setConfig("propertiesInDocument", "visible"); return true; })()`);
	await viewNote(ui, note, null, "live");
	await ui.untilTrue(`!!document.querySelector(${lit(`${PROPERTIES.selector} .metadata-property`)})`, "the note's properties");
	await pause(RENDER_MS);
}

/** Manabi's settings tab with the section `heading` scrolled to the top of the list. */
async function settingsSection(ui: Driver, heading: string): Promise<void> {
	await ui.openSettings("manabi");
	const found = await ui.eval<boolean>(`(() => {
		const root = ${SETTINGS_ROOT};
		const head = root && [...root.querySelectorAll(".setting-item-heading")].find((h) => (h.querySelector(".setting-item-name") || h).textContent.trim() === ${lit(heading)});
		head?.scrollIntoView({ block: "start" });
		return !!head;
	})()`);
	if (!found) throw new Error(`No settings heading "${heading}" in Manabi's tab`);
	await pause(RENDER_MS);
}

/**
 * Manabi's settings at the page entry `page` (Linking, Templates): its row
 * clicked, then `ready` awaited, so the page is rendered before the shot.
 */
async function settingsPage(ui: Driver, page: string, ready: () => Promise<unknown>): Promise<void> {
	await ui.openSettings("manabi");
	const clicked = await ui.eval<boolean>(`(() => { const row = [...(${SETTINGS_ROOT}).querySelectorAll(".setting-item")].find((r) => r.querySelector(".setting-item-name")?.textContent === ${lit(page)}); row?.click(); return !!row; })()`);
	if (!clicked) throw new Error(`No ${lit(page)} row in Manabi's settings`);
	await ready();
	await pause(RENDER_MS);
}

/** The Templates page, once its status rows are in. */
function templatesPage(ui: Driver): Promise<void> {
	return settingsPage(ui, "Templates", () => ui.until(() => ui.eval<unknown[]>(templateRowsSnippet()), (rows) => rows.length > 0, "the Templates page's status rows"));
}

/** The Linking page (spec 005), once its last row "Numbered targets" is shown. */
function linkingPage(ui: Driver): Promise<void> {
	const last = "Numbered targets";
	return settingsPage(ui, "Linking", () => ui.until(() => ui.eval<SettingShown>(settingShownSnippet(last)), (shown) => shown.row, `the Linking page with its row "${last}"`));
}

/**
 * The kanji template looks written by an older plugin version (the vault
 * file is the bundled default plus a line, recorded as written), so the
 * update check offers it; both changes register their undo first.
 */
async function olderKanjiTemplate(ui: Driver): Promise<void> {
	const templates = "app.plugins.plugins.manabi.services.templates";
	const file = await ui.eval<string>(`${templates}.status().then((rows) => rows.find((r) => r.id === "kanji").path)`);
	const older = `${(await ui.eval<string>(`${templates}.bundledText("kanji")`)).replace(/\n?$/, "\n")}Older default line.\n`;
	const before = await ui.eval<string>(`JSON.stringify(app.plugins.plugins.manabi.data.templates)`);
	ui.onCleanup(() => ui.withPlugin(`p.data.templates = JSON.parse(${lit(before)})`));
	await ui.vaultSwap(file, older);
	await ui.withPlugin(`p.data.templates.entries.kanji = { writtenHash: ${lit(await hashTemplate(older))}, skippedHashes: [] }; p.data.templates.lastNotifiedVersion = ""`);
}

/** Another Quick Switcher's "Romaji Search" (found by its name, so the generated command id does not matter) with `query` typed. */
async function romajiSearch(ui: Driver, query: string): Promise<void> {
	const id = await ui.eval<string | null>(`Object.values(app.commands.commands).find((c) => c.id.startsWith("obsidian-another-quick-switcher:") && / Romaji Search$/.test(c.name))?.id ?? null`);
	if (id === null) throw new Error(`Another Quick Switcher has no "Romaji Search" command in the demo vault`);
	await ui.command(id);
	await ui.untilTrue(`!!document.querySelector(".modal-container .prompt input")`, "Another Quick Switcher's search");
	const typed = await ui.eval<boolean>(`(() => {
		const input = document.querySelector(".modal-container .prompt input");
		if (!input) return false;
		Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set.call(input, ${lit(query)});
		input.dispatchEvent(new Event("input", { bubbles: true }));
		return true;
	})()`);
	if (!typed) throw new Error("The search input went away before typing");
	await ui.untilTrue(`document.querySelectorAll(".modal-container .prompt .suggestion-item").length > 0`, `results for "${query}"`);
	await pause(RENDER_MS);
}

/** The active editor scrolled so the note's last line (the flashcard line) shows. */
async function scrollToEnd(ui: Driver): Promise<void> {
	await ui.eval(`(() => { const e = app.workspace.activeLeaf.view.editor; const last = e.lastLine(); e.scrollIntoView({ from: { line: last, ch: 0 }, to: { line: last, ch: 0 } }, true); return true; })()`);
	await pause(RENDER_MS);
}

/** A verb that is not in the demo vault, so the form shows no "already exists" banner (test/live-unit/docShots.test.ts checks it). */
export const VOCAB_FORM: readonly FormEntry[] = [
	["type", "verb"],
	["title", "飲む"],
	["reading", "のむ"],
];

const KANJI_FORM: readonly FormEntry[] = [
	["title", "本"],
	["on_reading_rows", "ホン", 0],
	["on_reading_rows", "日本", 1],
	["on_reading_rows", "Japan", 2],
];

// ── Registry ──────────────────────────────────────────────────────────

const N = DEMO_NOTES;

const settingsShot = (name: string, region: HeadingSpan, height?: number): DocShot => ({
	name,
	region,
	...(height === undefined ? {} : { height }),
	scene: (ui) => settingsSection(ui, region.heading),
});

/** Every shot of the SDD's screenshot set ("User Interface & UX"). */
export const DOC_SHOTS: readonly DocShot[] = [
	// README: the whole window (1200 × 800).
	{
		name: "readme-vocab-form",
		region: "window",
		scene: async (ui) => {
			await viewNote(ui, N.vocab, "manabi-vocab");
			await openForm(ui, "new-vocab", VOCAB_FORM);
		},
	},
	{ name: "readme-chapter", region: "window", scene: (ui) => viewNote(ui, N.chapter, "manabi-chapter-notes") },
	{ name: "readme-home", region: "window", scene: (ui) => viewNote(ui, N.home, "manabi-home") },

	// Getting started.
	{
		name: "setup-preview",
		region: DIALOG,
		scene: async (ui) => {
			await ui.command("manabi:initialize-vault");
			await ui.untilModal("Initialize vault: preview");
			await pause(RENDER_MS);
		},
	},
	{
		name: "type-picker",
		region: PROMPT,
		scene: async (ui) => {
			await ui.command("manabi:new-any");
			await ui.untilPrompt(TYPE_PICKER_PLACEHOLDER);
			await pause(RENDER_MS);
		},
	},
	{ name: "form-new-vocab", region: ACTIVE_VIEW, scene: (ui) => openForm(ui, "new-vocab", VOCAB_FORM) },
	{ name: "note-book", region: ACTIVE_VIEW, scene: (ui) => viewNote(ui, N.book, "manabi-chapters") },
	{ name: "form-new-chapter", region: ACTIVE_VIEW, scene: (ui) => newChapterOfBook(ui, "New Friends") },
	{ name: "note-chapter", region: ACTIVE_VIEW, scene: (ui) => viewNote(ui, N.chapter, "manabi-chapter-notes") },
	{
		name: "side-panel",
		region: SIDE_PANEL,
		scene: async (ui) => {
			await viewNote(ui, N.chapter, "manabi-chapter-notes");
			await ui.command("manabi:open-side-panel");
			await ui.untilTrue(`app.workspace.getLeavesOfType("manabi-side-panel").length > 0`, "the side panel");
			await pause(RENDER_MS);
		},
	},

	// Note kinds.
	{
		name: "note-vocab",
		region: ACTIVE_VIEW,
		scene: async (ui) => {
			await viewNote(ui, N.vocab, "manabi-vocab");
			await ui.untilTrue(`!!document.querySelector(".workspace-leaf.mod-active .block-language-manabi-vocab .mnb-vocab-card")`, "the vocab card");
		},
	},
	{ name: "note-kanji", region: ACTIVE_VIEW, scene: (ui) => viewNote(ui, N.kanji, null) },
	{ name: "form-new-kanji", region: ACTIVE_VIEW, scene: (ui) => openForm(ui, "new-kanji", KANJI_FORM) },
	{ name: "note-grammar", region: ACTIVE_VIEW, scene: (ui) => viewNote(ui, N.grammar, null) },
	{ name: "note-collection", region: ACTIVE_VIEW, scene: (ui) => viewNote(ui, N.collection, "manabi-collection") },
	{ name: "note-personal", region: ACTIVE_VIEW, scene: (ui) => viewNote(ui, N.personal, null) },
	{ name: "note-exercise", region: ACTIVE_VIEW, scene: (ui) => viewNote(ui, N.exercise, null) },

	// Flashcards and review.
	{
		name: "flashcard-line",
		region: FLASHCARD_SECTION,
		scene: async (ui) => {
			await viewNote(ui, N.vocab, null, "live");
			await scrollToEnd(ui);
		},
	},
	{ name: "review-tags", region: PROPERTIES, scene: (ui) => propertiesShown(ui, N.vocab) },

	// Settings: one section each, measured in the settings' own window.
	settingsShot("settings-languages", { heading: "Languages and translation" }),
	settingsShot("settings-romaji", { heading: "Romaji" }),
	// Spec 005: the linking settings have their own page; the main page only links to it.
	{ name: "settings-linking", region: SETTINGS_PAGE, scene: linkingPage },
	settingsShot("settings-flashcards", { heading: "Flashcards" }),
	settingsShot("settings-reviews", { heading: "Reviews" }),
	settingsShot("settings-notes", { heading: "Notes" }),
	// The line order list has its own heading but belongs to Display.
	settingsShot("settings-display", { heading: "Display", through: "Sentence line order" }, TALL.display),
	settingsShot("settings-folders", { heading: "Folders" }, TALL.folders),
	{ name: "settings-templates", region: SETTINGS_PAGE, height: TALL.templates, scene: templatesPage },

	// Templates and Another Quick Switcher (Should).
	{
		name: "template-updates",
		region: DIALOG,
		scene: async (ui) => {
			await olderKanjiTemplate(ui);
			await ui.command("manabi:check-template-updates");
			await ui.untilModal("Template updates");
			await pause(RENDER_MS);
		},
	},
	{ name: "quick-switcher-romaji", region: PROMPT, scene: (ui) => romajiSearch(ui, "arigatou") },
];

/**
 * How the screenshot run (test/live/screenshots.test.ts, ADR-15) brings
 * real Obsidian into each mockup screen and state: one scenario per
 * reachable `screen:state` of the mockup registry, run on the shared
 * screenshot vault, and the states that cannot be reached without contrived
 * setup, each with the reason. test/live-unit/mockups.test.ts checks that
 * both lists together cover the registry exactly.
 *
 * A scenario leaves Obsidian showing the state. Each change to the vault,
 * the settings or Obsidian itself registers its undo (`ui.onCleanup`) as soon
 * as it is made; the runner drains them after the capture even when the
 * scenario failed half-way (test/live/cleanups.ts), so later scenarios start clean.
 */

import { VIRTUAL_LINKER_ID } from "../../src/adapters/PluginShim";
import { hashTemplate } from "../../src/core/template/hash";
import type { TemplateId } from "../../src/core/types";
import { Driver, ESCAPE, MOD } from "./driver";
import { LIVE_FOLDERS, SHARED_TERM_LINES, WORD_TYPE_LINKS, bookNote, chapterNote, chapterTags, dataFile, grammarNote, kanjiNote, linkerSampleNote, note, sharedTermFixture, vocabNote, wordTypeFixture } from "./fixtures";
import {
	MANABI_TAB_SHOWN,
	SETTINGS_ROOT,
	boxOfSnippet,
	lit,
	menuSnippet,
	setCursorSnippet,
	settingShownSnippet,
	targetStripSnippet,
	templateRowsSnippet,
	settingsLayoutSnippet,
	wordTypeLinksSnippet,
	type Box,
	type MenuSeen,
	type SettingShown,
	type SettingsLayout,
	type TargetStripSeen,
	type WordTypeLinksSeen,
} from "./page";
import { templateMixMismatches, templateSetup, type TemplateRowShown } from "./templateMix";
import { sleep } from "./wait";

/** The type picker's input placeholder (src/ui/modals/TypePicker.ts; a Unicode ellipsis). */
export const TYPE_PICKER_PLACEHOLDER = "Type to filter\u2026";

/** Brings Obsidian into one mockup state; every change it makes registers its undo with `ui.onCleanup` right away. */
export type Scenario = (ui: Driver) => Promise<void>;

// ── Screenshot vault ──────────────────────────────────────────────────

const KAKU = vocabNote({ title: "書く", type: "verb", reading: "かく", meaning: "to write", props: { verb_class: "godan", forms_masu: ["書きます"], forms_te: ["書いて"], forms_ta: ["書いた"], ...chapterProps() } });
const YOMU = vocabNote({ title: "読む", type: "verb", reading: "よむ", meaning: "to read", props: { verb_class: "godan" } });
const IKU = vocabNote({ title: "行く", type: "verb", reading: "いく", meaning: "to go", props: { verb_class: "godan" } });
const AKAI = vocabNote({ title: "赤い", type: "adjective", reading: "あかい", meaning: "red", props: { adjective_class: "i", forms_adj_pres_neg_plain: ["赤くない"], forms_adj_past_aff_plain: ["赤かった"] } });
const GAKUSEI = vocabNote({ title: "学生", reading: "がくせい", meaning: "student" });
const HANASU = vocabNote({ title: "話す", type: "verb", reading: "はなす", meaning: "to speak", props: { verb_class: "godan", tags: ["manabi/vocab/verb", "linker-include", "handsoff"] } });
const BROKEN = vocabNote({ title: "壊れる", type: "verb", reading: "こわれる", meaning: "to break", body: "```manabi-verbs\nnot-a-class\n```\n\n```manabi-forms\n```\n" });

/** 書く belongs to Genki chapter 1, so the chapter view and side panel list it. */
function chapterProps(): Record<string, unknown> {
	return { tags: ["manabi/vocab/verb", "linker-include", ...chapterTags("GK1", 1)] };
}

const BOOK = bookNote("Genki", "GK1");
const CHAPTER_1 = chapterNote("Genki", "GK1", 1);
const CHAPTER_2 = chapterNote("Genki", "GK1", 2);
const CHAPTER_3: [string, string] = [CHAPTER_1[0].replace("Chapter 1", "Chapter 3"), chapterNote("Genki", "GK1", 3)[1] + "\nSee [[Gone note]].\n"];
const EMPTY_BOOK = bookNote("Empty Book", "EB1");
const COLLECTION: [string, string] = [`${LIVE_FOLDERS.collections}/Food.md`, note({ tags: ["manabi/collection", "manabi/collection/food"], collection_code: "food" }, "# Food\n\n```manabi-collection\n```\n")];
const HOME: [string, string] = ["Manabi.md", note({ cssclasses: ["manabi-home"] }, "```manabi-home\n```\n")];
const SENTENCES: [string, string] = ["Notes/Sentences.md", "# Sentences\n\n学生が来ました。\n"];
const OTHER: [string, string] = ["Notes/Other.md", "# Other\n\nA note that is not a Manabi note.\n"];
const SAMPLE: [string, string] = ["Notes/Sample.md", linkerSampleNote()];
/** Spec 005 (#46): the mockup's shared word さん, owned by the vocab note さん and the kanji 山; the diary uses it. */
const SHARED = sharedTermFixture({ grammar: false });

/** The shared vault of the screenshot run: set up, short folders, one note per view the mockups show. */
export function screenshotVaultFiles(): Record<string, string> {
	return {
		...dataFile(),
		...Object.fromEntries([KAKU, YOMU, IKU, AKAI, GAKUSEI, HANASU, BROKEN, kanjiNote("学"), grammarNote("〜ている"), BOOK, CHAPTER_1, CHAPTER_2, CHAPTER_3, EMPTY_BOOK, COLLECTION, HOME, SENTENCES, OTHER, SAMPLE]),
		...SHARED.files,
	};
}

/** A note over the 500 KB linker limit, generated at run time. */
export const LARGE_NOTE = "Notes/Large.md";
const largeNote = (): string => `# Large\n\n${"学生が本を読む。\n".repeat(30_000)}`;

// ── Steps ─────────────────────────────────────────────────────────────

async function form(ui: Driver, command: string, fields: Array<[string, string | boolean]> = []): Promise<void> {
	await ui.command(`manabi:${command}`);
	await ui.untilForm((f) => "title" in f.fields || "ja" in f.fields, `the ${command} form`);
	for (const [id, value] of fields) await ui.setField(id, value);
	await sleep(300);
}

async function editOf(ui: Driver, notePath: string): Promise<void> {
	await ui.open(notePath, "preview");
	await ui.command("manabi:edit-vocab");
	await ui.untilForm((f) => f.heading.startsWith("Edit vocab"), `the edit form of ${notePath}`);
}

async function sidePanel(ui: Driver, notePath: string): Promise<void> {
	await ui.open(notePath, "preview");
	await ui.command("manabi:open-side-panel");
	await ui.untilTrue(`app.workspace.getLeavesOfType("manabi-side-panel").length > 0`, "the side panel");
	await sleep(500);
}

let settingsLayoutLogged = false;

/**
 * Once per run: logs where the settings put their content column and which
 * stylesheet rules do it, for Manabi's tab and the first tab Obsidian
 * lists (a core tab), to tell Obsidian's layout from Manabi's styles. Diagnostic
 * only: a failure is logged, the scenario goes on at Manabi's tab.
 */
async function logSettingsLayout(ui: Driver): Promise<void> {
	if (settingsLayoutLogged) return;
	settingsLayoutLogged = true;
	try {
		const manabi = await ui.eval<SettingsLayout>(settingsLayoutSnippet());
		const coreTab = await ui.eval<string>(`(() => { const tabs = app.setting.settingTabs || []; const id = tabs[0] ? tabs[0].id : "about"; app.setting.openTabById(id); return id; })()`);
		await sleep(500);
		const general = await ui.eval<SettingsLayout>(settingsLayoutSnippet());
		console.log(`[live] SETTINGS-LAYOUT ${JSON.stringify({ manabi, core: { id: coreTab, ...general } })}`);
	} catch (e) {
		console.warn(`[live] SETTINGS-LAYOUT failed: ${e instanceof Error ? e.message : String(e)}`);
	} finally {
		await ui.eval(`(() => { app.setting.openTabById("manabi"); return true; })()`).catch(() => undefined);
		await ui.untilTrue(MANABI_TAB_SHOWN, "Manabi's settings tab again").catch(() => undefined);
	}
}

/** Manabi's Linking page (spec 005): its last row is "Numbered targets". */
function linkingPage(ui: Driver): Promise<void> {
	return settingsPage(ui, "Linking", "Numbered targets");
}

async function settingsAt(ui: Driver, rowName?: RegExp): Promise<void> {
	await ui.openSettings("manabi");
	await logSettingsLayout(ui);
	if (rowName === undefined) return;
	await ui.eval(`(() => {
		const re = new RegExp(${lit(rowName.source)}, ${lit(rowName.flags)});
		const row = [...(${SETTINGS_ROOT}).querySelectorAll(".setting-item")].find((r) => re.test(r.querySelector(".setting-item-name")?.textContent ?? ""));
		row?.scrollIntoView({ block: "center" });
		return !!row;
	})()`);
}

/**
 * Opens the settings page entry `page` of Manabi's tab (Linking, Templates)
 * by clicking its row, and waits until the page shows its row `ready`.
 */
async function settingsPage(ui: Driver, page: string, ready: string): Promise<void> {
	await settingsAt(ui, new RegExp(`^${page}$`));
	await ui.eval(`(() => { const row = [...(${SETTINGS_ROOT}).querySelectorAll(".setting-item")].find((r) => r.querySelector(".setting-item-name")?.textContent === ${lit(page)}); row?.click(); return !!row; })()`);
	await ui.until(() => ui.eval<SettingShown>(settingShownSnippet(ready)), (s) => s.row, `the ${page} page with its row "${ready}"`);
}

async function viewNote(ui: Driver, notePath: string): Promise<void> {
	await ui.open(notePath, "preview");
	await sleep(800);
}

/** Selects line `line` of the active editor (whole line). */
async function selectLine(ui: Driver, line: number): Promise<void> {
	await ui.eval(`(() => { const e = app.workspace.activeLeaf.view.editor; e.focus(); e.setSelection({ line: ${lit(line)}, ch: 0 }, { line: ${lit(line)}, ch: e.getLine(${lit(line)}).length }); return true; })()`);
}

const BROKEN_TEMPLATE = "---\ntags: [unclosed\n---\n# {{title}}\n";
const PLACEHOLDER_TEMPLATE = "---\ntags: []\n---\n{{meaning_fr}}\n\n```manabi-vocab\n```\n";

/** Removes the notes on cleanup (whether or not the scenario got to create them). */
function removeOnCleanup(ui: Driver, paths: string[]): void {
	ui.onCleanup(async () => {
		for (const p of paths) await ui.vaultRemove(p);
	});
}

/** Sets a value through the plugin now and registers `undo` (same form: `p` = the plugin) first. */
async function withPluginUndone(ui: Driver, change: string, undo: string): Promise<void> {
	ui.onCleanup(() => ui.withPlugin(undo));
	await ui.withPlugin(change);
}

/**
 * Marks a plugin as enabled for Manabi's PluginShim (`enabledPlugins`) and,
 * with `plugin`, puts a stand-in object under `app.plugins.plugins[id]` (a
 * JS expression). The undo is registered first and removes both. Nothing is
 * installed on disk.
 */
async function stubPlugin(ui: Driver, id: string, plugin: string | null = null): Promise<void> {
	ui.onCleanup(async () => {
		await ui.eval(`(() => { app.plugins.enabledPlugins.delete(${lit(id)}); if (${lit(plugin !== null)}) delete app.plugins.plugins[${lit(id)}]; return true; })()`);
	});
	await ui.eval(`(() => {
		app.plugins.enabledPlugins.add(${lit(id)});
		if (${lit(plugin !== null)}) app.plugins.plugins[${lit(id)}] = ${plugin ?? "null"};
		return true;
	})()`);
}

/** Virtual Linker counts as enabled (AC-10.6) and the linker is rebuilt for it; the undo resets the linker setting and rebuilds again. */
async function virtualLinkerOn(ui: Driver): Promise<void> {
	ui.onCleanup(() => ui.withPlugin(`p.settings.linker.enabled = null; await p.services.linker.reconfigure()`));
	await stubPlugin(ui, VIRTUAL_LINKER_ID);
	await ui.eval(`app.plugins.plugins.manabi.services.linker.reconfigure().then(() => true)`);
}

/** A Translate stand-in whose `translate` never answers (`pending`) or rejects (`failing`), as `plugins.translate.api` (TranslateAdapter). */
function translateStub(mode: "pending" | "failing"): string {
	const answer = mode === "pending" ? "new Promise(() => undefined)" : 'Promise.reject(new Error("quota exceeded"))';
	return `{ api: { canTranslate: true, translate: () => ${answer} } }`;
}

/**
 * Makes the template `id` look written by an older plugin version: the vault
 * file is the bundled default plus a line, recorded as written (`writtenHash`);
 * `edited` adds a user line on top, so it counts as modified. Both changes
 * register their undo before they are made. `file` defaults to the live
 * vault's template folder.
 */
async function olderTemplate(ui: Driver, id: string, edited: boolean, file = `${LIVE_FOLDERS.templates}/${id}.md`): Promise<void> {
	const bundled = await ui.eval<string>(`app.plugins.plugins.manabi.services.templates.bundledText(${lit(id)})`);
	const older = `${bundled.replace(/\n?$/, "\n")}Older default line.\n`;
	const before = await ui.eval<string>(`JSON.stringify(app.plugins.plugins.manabi.data.templates)`);
	ui.onCleanup(() => ui.withPlugin(`p.data.templates = JSON.parse(${lit(before)})`));
	await ui.vaultSwap(file, edited ? `${older}My own line.\n` : older);
	const hash = await hashTemplate(older);
	await ui.withPlugin(`p.data.templates.entries[${lit(id)}] = { writtenHash: ${lit(hash)}, skippedHashes: [] }; p.data.templates.lastNotifiedVersion = ""`);
}

/**
 * Gives the templates the mockup's status mix (TEMPLATE_MIX): the bundled
 * default at each template's configured path, an older recorded version
 * for "update", an edited default for "modified", no file for "missing".
 * The manifest is restored and every file put back or removed afterwards.
 */
async function templateMix(ui: Driver): Promise<void> {
	const before = await ui.eval<string>(`JSON.stringify(app.plugins.plugins.manabi.data.templates)`);
	ui.onCleanup(() => ui.withPlugin(`p.data.templates = JSON.parse(${lit(before)})`));
	const rows = await ui.eval<Array<{ id: TemplateId; path: string }>>(`app.plugins.plugins.manabi.services.templates.status().then((rows) => rows.map((r) => ({ id: r.id, path: r.path })))`);
	await removeCreatedFolders(ui, rows.map((r) => r.path));
	for (const { id, path } of rows) {
		const setup = templateSetup(id);
		if (setup === "older") await olderTemplate(ui, id, false, path);
		else if (setup === "absent") await vaultAbsent(ui, path);
		else {
			const bundled = await ui.eval<string>(`app.plugins.plugins.manabi.services.templates.bundledText(${lit(id)})`);
			await ui.vaultSwap(path, setup === "edited" ? `${bundled.replace(/\n?$/, "\n")}My own line.\n` : bundled);
		}
	}
}

/** For each parent folder of `files` that does not exist yet: an undo that removes it again if it is empty then. */
async function removeCreatedFolders(ui: Driver, files: readonly string[]): Promise<void> {
	const folders = [...new Set(files.map((f) => f.split("/").slice(0, -1).join("/")).filter((f) => f !== ""))];
	const missing = await ui.eval<string[]>(`${lit(folders)}.filter((f) => !app.vault.getFolderByPath(f))`);
	for (const folder of missing) {
		ui.onCleanup(() => ui.eval(`(async () => { const f = app.vault.getFolderByPath(${lit(folder)}); if (f && f.children.length === 0) await app.vault.delete(f); return true; })()`).then(() => undefined));
	}
}

/** Removes `rel` if it exists, registering first the undo that writes it back. */
async function vaultAbsent(ui: Driver, rel: string): Promise<void> {
	const before = await ui.eval<string | null>(`(async () => { const f = app.vault.getFileByPath(${lit(rel)}); return f ? await app.vault.read(f) : null; })()`);
	if (before === null) return;
	ui.onCleanup(() => ui.vaultPut(rel, before).then(() => undefined));
	await ui.vaultRemove(rel);
}

/**
 * Replaces `app.vault.create` (fails from the `failFrom`-th call on) and
 * `fileManager.trashFile` (always fails). The undo is registered first; it
 * restores each method as it was: the own property back, or deleted when
 * the method came from the prototype.
 */
async function failingWrites(ui: Driver, failFrom: number): Promise<void> {
	ui.onCleanup(async () => {
		await ui.eval(`(() => {
			const w = window.__mnbWrites;
			if (!w) return true;
			for (const [target, name, saved] of [[app.vault, "create", w.create], [app.fileManager, "trashFile", w.trash]]) {
				if (saved.own) target[name] = saved.fn; else delete target[name];
			}
			delete window.__mnbWrites;
			return true;
		})()`);
	});
	await ui.eval(`(() => {
		const vault = app.vault, fm = app.fileManager;
		const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
		window.__mnbWrites = { create: { own: own(vault, "create"), fn: vault.create }, trash: { own: own(fm, "trashFile"), fn: fm.trashFile }, calls: 0 };
		const create = vault.create;
		vault.create = function (...args) { window.__mnbWrites.calls++; if (window.__mnbWrites.calls >= ${lit(failFrom)}) return Promise.reject(new Error("disk full (simulated)")); return create.apply(this, args); };
		fm.trashFile = () => Promise.reject(new Error("file in use (simulated)"));
		return true;
	})()`);
}

/** The vocab form for 食べる with the kanji companion ticked, then Create; the undo removes both notes. */
async function createTaberu(ui: Driver): Promise<void> {
	removeOnCleanup(ui, [`${LIVE_FOLDERS.vocab}/食べる.md`, `${LIVE_FOLDERS.kanji}/食.md`]);
	await form(ui, "new-vocab", [["type", "verb"], ["title", "食べる"], ["reading", "たべる"]]);
	await ui.setCheck("Create kanji note 食", true);
	await ui.click("form", "Create");
}

/** The diary's ambiguous word さん in the active leaf. */
const AMBIGUOUS = ".workspace-leaf.mod-active a.mnb-auto-link.mnb-ambiguous";

/**
 * The diary in `mode`, its first line holding the cursor (Live Preview draws
 * no link on the cursor line), once さん is drawn and visible. Visible, not
 * only present: after Live Preview the hidden editor of the same leaf still
 * holds its anchor while Reading view renders.
 */
async function diary(ui: Driver, mode: "live" | "preview", notePath = SHARED.diary): Promise<void> {
	await ui.open(notePath, mode);
	if (mode === "live") await ui.eval(setCursorSnippet(0));
	await ui.until(() => ui.eval<Box | null>(boxOfSnippet(AMBIGUOUS)), (box) => box !== null, `the double-underlined word さん visible in ${mode}`);
}

/**
 * The strip of さん, from a real hover in Reading view (the strip there
 * hides only on scroll, Escape, outside clicks and linker changes, not on
 * editor viewport updates). `notePath`: a note whose first word with several
 * targets is さん (default: the shared word's diary). On the emulated phone the hover is a mouse
 * hover too; a long-press stays a device check (T5.2).
 */
async function strip(ui: Driver, notePath = SHARED.diary): Promise<void> {
	await diary(ui, "preview", notePath);
	ui.onCleanup(async () => {
		await ui.mouseAway();
		await ui.eval(`(() => { app.plugins.plugins.manabi.targets?.hideStrip(); return true; })()`);
	});
	await ui.hover(AMBIGUOUS);
	await ui.until(() => ui.eval<TargetStripSeen>(targetStripSnippet()), (s) => s.shown, "the target strip above さん");
}

// ── Word type colours (spec 006) ──────────────────────────────────────

/**
 * The word type notes of the live tests (fixtures.ts `wordTypeFixture`:
 * vocab notes of every type, the sample note and its `manabi-plain` twin).
 * They join the vault only for the word type states: 食べる would clash
 * with the vocab form states that create it, and the home, chapter and
 * collection views keep their counts.
 */
const WORD_TYPES = wordTypeFixture();

/**
 * The mockup's diary for several targets: さん (the vocab note さん, a noun,
 * and the kanji 山 of the shared word), かえる (帰る, a verb, and 蛙, a noun:
 * they disagree) and かみ (紙 and 髪, both nouns).
 */
const WORD_TYPE_DIARY: [string, string] = [`${LIVE_FOLDERS.notes}/Diary 2026-12-09.md`, "# Diary 2026-12-09\n\n今日は晴れでした。\n田中さんはもうかえる。\n\nかみに名前を書いてください。\n"];

/** Links of the sample note, all its lines drawn: ten words, seven of them coloured with default settings. */
const SAMPLE_LINKS = Object.values(WORD_TYPE_LINKS);
const SAMPLE_COLOURED = SAMPLE_LINKS.filter((l) => l.wordType !== null).length;

const WORD_TYPE_ROOT = {
	live: ".workspace-leaf.mod-active .markdown-source-view.is-live-preview",
	preview: ".workspace-leaf.mod-active .markdown-preview-view",
} as const;

/** Puts the word type notes and the diary into the vault; each undo removes its note again. */
async function wordTypeNotes(ui: Driver): Promise<void> {
	for (const [rel, text] of Object.entries({ ...WORD_TYPES.files, [WORD_TYPE_DIARY[0]]: WORD_TYPE_DIARY[1] })) await ui.vaultSwap(rel, text);
}

/**
 * The word type notes in the vault, `notePath` open in `mode` (Live Preview:
 * cursor on the heading, so no linked line shows its source) once its links
 * pass `accept`. The index takes the new notes in after they are written;
 * the open view redraws when it has.
 */
async function wordTypeView(ui: Driver, notePath: string, mode: keyof typeof WORD_TYPE_ROOT, accept: (seen: WordTypeLinksSeen) => boolean, what: string): Promise<void> {
	await wordTypeNotes(ui);
	await ui.open(notePath, mode);
	if (mode === "live") {
		const text = notePath === WORD_TYPE_DIARY[0] ? WORD_TYPE_DIARY[1] : (WORD_TYPES.files[notePath] ?? "");
		await ui.eval(setCursorSnippet(Math.max(0, text.split("\n").findIndex((l) => l.startsWith("# ")))));
	}
	await ui.until(() => ui.eval<WordTypeLinksSeen>(wordTypeLinksSnippet(WORD_TYPE_ROOT[mode])), accept, what);
}

const allColoured = (seen: WordTypeLinksSeen): boolean => seen.links.filter((l) => l.wordType !== null).length === SAMPLE_COLOURED;
const allDrawnUncoloured = (seen: WordTypeLinksSeen): boolean => seen.links.length === SAMPLE_LINKS.length && seen.links.every((l) => l.wordType === null);
const typeOf = (seen: WordTypeLinksSeen, text: string): string | null | undefined => seen.links.find((l) => l.text === text)?.wordType;
/** さん and かみ coloured as nouns, かえる drawn without a word type. */
const diaryTyped = (seen: WordTypeLinksSeen): boolean => typeOf(seen, "さん") === "noun" && typeOf(seen, "かみ") === "noun" && typeOf(seen, "かえる") === null;

/** Word type colours turned off through the plugin (saveSettings redraws open views); the undo turns them on again. */
function wordTypeColoursOff(ui: Driver): Promise<void> {
	return withPluginUndone(ui, `p.settings.linker.wordTypes.enabled = false`, `p.settings.linker.wordTypes.enabled = true`);
}

// ── Scenarios ─────────────────────────────────────────────────────────

export const SCENARIOS: Record<string, Scenario> = {
	"vocab:empty": (ui) => form(ui, "new-vocab"),
	"vocab:kana": (ui) => form(ui, "new-vocab", [["title", "たべもの"]]),
	"vocab:kanji": (ui) => form(ui, "new-vocab", [["type", "verb"], ["title", "食べる"], ["reading", "たべる"]]),
	"vocab:ime": async (ui) => {
		await form(ui, "new-vocab");
		await ui.eval(`(() => { const i = document.querySelector('.workspace-leaf.mod-active .mnb-row[data-field="title"] input'); i?.focus(); return !!i; })()`);
		ui.onCleanup(async () => void (await ui.cdp.insertText("")));
		await ui.cdp.imeSetComposition("たべ");
	},
	"vocab:edited": (ui) => form(ui, "new-vocab", [["title", "たべもの"], ["romaji", "tabemono (food)"]]),
	"vocab:duplicate": (ui) => form(ui, "new-vocab", [["title", "学生"], ["reading", "がくせい"]]),
	"vocab:invalid": (ui) => form(ui, "new-vocab", [["title", "食べる/飲む?"]]),
	"vocab:pending": async (ui) => {
		await stubPlugin(ui, "translate", translateStub("pending"));
		await form(ui, "new-vocab", [["title", "ねこ"]]);
		await sleep(1_000);
	},
	"vocab:unavailable": async (ui) => {
		await stubPlugin(ui, "translate", translateStub("failing"));
		await form(ui, "new-vocab", [["title", "ねこ"]]);
		await ui.untilForm((f) => JSON.stringify(f.fields).includes("Translation unavailable"), "the translation-unavailable hint");
	},
	"vocab:failed": async (ui) => {
		ui.onCleanup(() => ui.eval(`app.vault.adapter.remove("Blocked").then(() => true, () => true)`).then(() => undefined));
		await ui.eval(`app.vault.adapter.write("Blocked", "a file where the vocab folder should be").then(() => true)`);
		await ui.untilTrue(`app.vault.getAbstractFileByPath("Blocked") !== null`, "the blocking file in the vault");
		await withPluginUndone(ui, `p.settings.folders.vocab = "Blocked"`, `p.settings.folders.vocab = ${lit(LIVE_FOLDERS.vocab)}`);
		await form(ui, "new-vocab", [["title", "のみもの"]]);
		await ui.click("form", "Create");
		await ui.untilForm((f) => f.banners.some((b) => b.text.includes("blocks the folder")), "the blocked-folder banner");
	},
	"vocab:template": async (ui) => {
		await ui.vaultSwap(`${LIVE_FOLDERS.templates}/vocab.md`, BROKEN_TEMPLATE);
		await form(ui, "new-vocab", [["title", "のみもの"]]);
		await ui.click("form", "Create");
		await ui.untilForm((f) => f.banners.length > 0, "the template error banner");
	},

	"edit:verb": (ui) => editOf(ui, KAKU[0]),
	"edit:adjective": (ui) => editOf(ui, AKAI[0]),
	"edit:typechange": async (ui) => {
		await editOf(ui, KAKU[0]);
		await ui.setField("type", "noun");
		await ui.untilForm((f) => f.banners.some((b) => b.buttons.includes("Keep forms")), "the keep-forms question");
	},
	"edit:conflict": async (ui) => {
		await ui.vaultSwap(KAKU[0], KAKU[1]);
		await editOf(ui, KAKU[0]);
		await ui.setField("meaning_en", "to write (edited in the form)");
		await ui.vaultPut(KAKU[0], KAKU[1].replace("meaning_en: to write", "meaning_en: to write (changed meanwhile)"));
		await sleep(800);
		await ui.eval(`(() => { app.workspace.setActiveLeaf(app.workspace.getLeavesOfType("manabi-form")[0], { focus: true }); return true; })()`);
		await ui.click("form", "Save");
		await ui.untilForm((f) => f.banners.some((b) => b.buttons.includes("Overwrite")), "the conflict banner");
	},
	"edit:rename": async (ui) => {
		await editOf(ui, KAKU[0]);
		await ui.setField("title", "描く");
	},
	"edit:rename-taken": async (ui) => {
		await editOf(ui, KAKU[0]);
		await ui.setField("title", "読む");
	},
	"edit:handsoff": (ui) => editOf(ui, HANASU[0]),

	"kanji:valid": (ui) => form(ui, "new-kanji", [["title", "飲"]]),
	"kanji:invalid": (ui) => form(ui, "new-kanji", [["title", "飲む"]]),
	"kanji:exists": (ui) => form(ui, "new-kanji", [["title", "学"]]),

	"other:grammar": (ui) => form(ui, "new-grammar", [["title", "〜てもいい"]]),
	"other:collection": (ui) => form(ui, "new-collection", [["title", "Food"], ["collection_code", "food"]]),
	"other:note": (ui) => form(ui, "new-note", [["title", "Study plan"]]),

	"book:book": (ui) => form(ui, "new-book", [["title", "Minna no Nihongo"]]),
	"book:book-taken": (ui) => form(ui, "new-book", [["title", "Genki 2"], ["book_code", "GK1"]]),
	"book:chapter": async (ui) => {
		await ui.open(BOOK[0], "preview");
		await form(ui, "new-chapter", [["title", "Shopping"]]);
	},
	"book:chapter-dup": async (ui) => {
		await ui.open(BOOK[0], "preview");
		await form(ui, "new-chapter", [["chapter_no", "1"], ["title", "Again"]]);
	},
	"book:exercise": async (ui) => {
		await ui.open(CHAPTER_1[0], "preview");
		await form(ui, "new-exercise", [["title", "Workbook p. 12"]]);
	},

	"sentence:noreading": async (ui) => {
		await ui.open(SENTENCES[0], "live");
		await ui.eval(setCursorSnippet(3));
		await form(ui, "add-example-sentence", [["ja", "先生が来ました。"]]);
	},
	"sentence:reading": async (ui) => {
		await ui.open(SENTENCES[0], "live");
		await selectLine(ui, 2);
		await form(ui, "add-example-sentence", [["reading", "がくせいがきました。"]]);
	},
	"sentence:selection": async (ui) => {
		await ui.open(SENTENCES[0], "live");
		await selectLine(ui, 2);
		await form(ui, "add-example-sentence");
	},

	"vnote:normal": (ui) => viewNote(ui, KAKU[0]),
	"vnote:romajioff": async (ui) => {
		await withPluginUndone(ui, `p.settings.romaji.enabled = false`, `p.settings.romaji.enabled = true`);
		await viewNote(ui, KAKU[0]);
	},
	"vnote:empty": (ui) => viewNote(ui, IKU[0]),
	"vnote:error": (ui) => viewNote(ui, BROKEN[0]),

	"chapter:normal": (ui) => viewNote(ui, CHAPTER_1[0]),
	"chapter:empty": (ui) => viewNote(ui, CHAPTER_2[0]),
	"chapter:missing": (ui) => viewNote(ui, CHAPTER_3[0]),

	"bnote:normal": (ui) => viewNote(ui, BOOK[0]),
	"bnote:empty": (ui) => viewNote(ui, EMPTY_BOOK[0]),

	"home:filled": (ui) => viewNote(ui, HOME[0]),
	"home:welcome": async (ui) => {
		// The index reads the tag root once at load: under another root no note is a Manabi note.
		ui.onCleanup(async () => {
			await ui.withPlugin(`p.settings.tagRoot = "manabi"`);
			await ui.reloadPlugin();
			await ui.indexReady();
		});
		await ui.withPlugin(`p.settings.tagRoot = "nothing-here"`);
		await ui.reloadPlugin();
		await ui.indexReady();
		await viewNote(ui, HOME[0]);
	},
	"home:uninit": async (ui) => {
		await withPluginUndone(ui, `p.data.initState = "dismissed"`, `p.data.initState = "done"`);
		await viewNote(ui, HOME[0]);
	},

	"linker:normal": async (ui) => {
		await ui.open(SAMPLE[0], "live");
		await ui.eval(setCursorSnippet(5));
		await ui.untilTrue(`document.querySelector(".workspace-leaf.mod-active .cm-content a.mnb-auto-link") !== null`, "automatic links");
	},
	"linker:hover": async (ui) => {
		await SCENARIOS["linker:normal"]?.(ui);
		ui.onCleanup(() => ui.mouseAway());
		await ui.hover(".workspace-leaf.mod-active .cm-content a.mnb-auto-link", MOD);
		await ui.untilTrue(`document.querySelector(".popover.hover-popover") !== null`, "the hover preview", 4_000);
		await sleep(600);
	},
	"linker:vlinker": async (ui) => {
		await virtualLinkerOn(ui);
		await ui.open(SAMPLE[0], "live");
		await sleep(800);
	},
	"linker:ambiguous": (ui) => diary(ui, "live"),
	"linker:strip": (ui) => strip(ui),
	"linker:strip-preview": async (ui) => {
		await strip(ui);
		// Straight from the word onto entry 2 (山 · kanji): no Mod, the strip's hover source previews without it.
		const entry = await ui.eval<Box | null>(boxOfSnippet(".mnb-target-strip .mnb-target-entry", 1));
		if (entry === null) throw new Error("The strip has no entry 2");
		await ui.moveTo({ x: entry.x + entry.width / 2, y: entry.y + entry.height / 2 });
		await ui.untilTrue(`document.querySelector(".popover.hover-popover") !== null`, "the page preview of entry 2", 4_000);
		await sleep(600);
	},
	"linker:menu": async (ui) => {
		await diary(ui, "preview");
		ui.onCleanup(() => ui.cdp.pressKey(ESCAPE));
		await ui.clickAt(AMBIGUOUS, 0, 0, "right");
		await ui.until(() => ui.eval<MenuSeen | null>(menuSnippet()), (m) => m !== null && m.items.length === SHARED.ranked.length, "the target menu of さん");
	},
	"linker:numbered": async (ui) => {
		await withPluginUndone(ui, `p.settings.linker.numberedTargets = true`, `p.settings.linker.numberedTargets = false`);
		await diary(ui, "live");
		await ui.untilTrue(`document.querySelector(".workspace-leaf.mod-active .mnb-target-numbers") !== null`, "the target numbers [1|2]");
	},
	"linker:own-note": async (ui) => {
		await viewNote(ui, SHARED.vocab);
		await ui.untilTrue(`document.querySelector(".workspace-leaf.mod-active a.internal-link.mnb-auto-link") !== null`, "the dotted link to 山 in the note さん");
	},

	// Spec 006: word type colours, on the sample note of the live tests (Live Preview) and the mockup's diary.
	"linker:word-types": (ui) => wordTypeView(ui, WORD_TYPES.sample, "live", allColoured, `the ${SAMPLE_COLOURED} coloured words of the sample note`),
	"linker:word-types-ambiguous": (ui) => wordTypeView(ui, WORD_TYPE_DIARY[0], "live", diaryTyped, "さん and かみ coloured as nouns, かえる uncoloured"),
	"linker:word-types-strip": async (ui) => {
		await wordTypeView(ui, WORD_TYPE_DIARY[0], "preview", diaryTyped, "さん and かみ coloured as nouns, かえる uncoloured (Reading view)");
		await strip(ui, WORD_TYPE_DIARY[0]);
		await ui.until(() => ui.eval<TargetStripSeen>(targetStripSnippet()), (s) => s.entries.some((e) => e.kind.includes("· noun")), "the strip entry さん · vocab · noun");
	},
	"linker:word-types-hover": async (ui) => {
		await wordTypeView(ui, WORD_TYPES.sample, "live", allColoured, `the ${SAMPLE_COLOURED} coloured words of the sample note`);
		ui.onCleanup(() => ui.mouseAway());
		await ui.hover(`${WORD_TYPE_ROOT.live} .cm-content a.mnb-auto-link[data-mnb-word-type="verb"]:not(.mnb-ambiguous)`, MOD);
		await ui.untilTrue(`document.querySelector(".popover.hover-popover") !== null`, "the page preview of 食べる", 4_000);
		await sleep(600);
	},
	"linker:word-types-plain": (ui) => wordTypeView(ui, WORD_TYPES.plain, "live", (s) => s.links.length === SAMPLE_LINKS.length && s.links.every((l) => l.plain), "every word of the manabi-plain note drawn under .manabi-plain"),
	"linker:word-types-off": async (ui) => {
		await wordTypeColoursOff(ui);
		await wordTypeView(ui, WORD_TYPES.sample, "live", allDrawnUncoloured, "every word of the sample note drawn without a word type");
	},

	"panel:chapter": (ui) => sidePanel(ui, CHAPTER_1[0]),
	"panel:vocab": (ui) => sidePanel(ui, KAKU[0]),
	"panel:other": (ui) => sidePanel(ui, OTHER[0]),

	"settings:general": (ui) => settingsAt(ui),
	"settings:notranslate": (ui) => settingsAt(ui, /translat/i),
	"settings:vlinker": async (ui) => {
		await virtualLinkerOn(ui);
		await linkingPage(ui);
	},
	"settings:vlinker-on": async (ui) => {
		await virtualLinkerOn(ui);
		await ui.withPlugin(`p.settings.linker.enabled = true`);
		await linkingPage(ui);
	},
	"settings:nosr": (ui) => settingsAt(ui, /spaced repetition/i),
	"settings:reviews": (ui) => settingsAt(ui, /note review/i),
	"settings:templates": async (ui) => {
		await templateMix(ui);
		await settingsPage(ui, "Templates", "Vocab");
		// The page must show the planned mix, so a wrong state cannot pass as the screenshot.
		await ui.until(async () => templateMixMismatches(await ui.eval<TemplateRowShown[]>(templateRowsSnippet())), (m) => m.length === 0, "the template status mix (Vocab default, Kanji update, Grammar modified, Book default, Chapter missing)");
	},
	// Spec 005: the Linking page. Links on with Virtual Linker enabled too (the warning), off by choice, off because of Virtual Linker.
	"settings:linking-page": async (ui) => {
		await virtualLinkerOn(ui);
		await ui.withPlugin(`p.settings.linker.enabled = true`);
		await linkingPage(ui);
	},
	"settings:linking-page-off": async (ui) => {
		await withPluginUndone(ui, `p.settings.linker.enabled = false`, `p.settings.linker.enabled = null`);
		await linkingPage(ui);
	},
	"settings:linking-page-vlinker": async (ui) => {
		await virtualLinkerOn(ui);
		await linkingPage(ui);
	},
	// Spec 006: the Word type colours section of the Linking page (its last type row is "Adverbs"), on and with its main toggle off.
	"settings:linking-page-word-types": (ui) => settingsPage(ui, "Linking", "Adverbs"),
	"settings:linking-page-word-types-off": async (ui) => {
		await wordTypeColoursOff(ui);
		await settingsPage(ui, "Linking", "Adverbs");
	},

	"modals:picker": async (ui) => {
		await ui.command("manabi:new-any");
		// Obsidian 1.15 does not render a SuggestModal's title: find the type picker by its placeholder.
		await ui.untilPrompt(TYPE_PICKER_PLACEHOLDER);
	},
	"modals:setup": async (ui) => {
		await ui.eval(`(() => { app.plugins.plugins.manabi.services.initializer.onSetup(); return true; })()`);
		await ui.untilModal("Set up Manabi");
	},
	"modals:folders": async (ui) => {
		await SCENARIOS["modals:setup"]?.(ui);
		await ui.click("modal", "Choose folder names first");
		await ui.untilModal("Folder names");
	},
	"modals:preview": async (ui) => {
		await ui.command("manabi:initialize-vault");
		await ui.untilModal("Initialize vault: preview");
	},
	"modals:report": async (ui) => {
		await SCENARIOS["modals:preview"]?.(ui);
		const preview = await ui.untilModal("Initialize vault: preview");
		await ui.click("modal", preview.buttons.at(-1) ?? "Finish");
		await ui.untilModal(/^(Manabi is (partly )?set up|Nothing to do)$/);
	},
	"modals:update": async (ui) => {
		await olderTemplate(ui, "kanji", false);
		await ui.command("manabi:check-template-updates");
		await ui.untilModal("Template updates");
	},
	"modals:update-mod": async (ui) => {
		await olderTemplate(ui, "grammar", true);
		await ui.command("manabi:check-template-updates");
		await ui.untilModal("Template updates");
	},
	"modals:rollback": async (ui) => {
		// Registered first, so the notes are removed after the writes work again (undo runs newest first).
		removeOnCleanup(ui, [`${LIVE_FOLDERS.kanji}/食.md`, `${LIVE_FOLDERS.vocab}/食べる.md`]);
		await failingWrites(ui, 2);
		await form(ui, "new-vocab", [["type", "verb"], ["title", "食べる"], ["reading", "たべる"]]);
		await ui.setCheck("Create kanji note 食", true);
		await ui.click("form", "Create");
		await ui.untilModal("Note not created");
	},

	"notices:first": async (ui) => {
		await withPluginUndone(ui, `p.data.initState = "never"`, `p.data.initState = "done"`);
		await ui.eval(`app.plugins.plugins.manabi.services.checkFirstRun().then(() => true)`);
		await ui.until(() => ui.notices(), (n) => n.length > 0, "the first-run notice");
	},
	"notices:kanji": async (ui) => {
		await createTaberu(ui);
		await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes("kanji note")), "the kanji notice");
	},
	"notices:placeholder": async (ui) => {
		removeOnCleanup(ui, [`${LIVE_FOLDERS.vocab}/のみもの.md`]);
		await ui.vaultSwap(`${LIVE_FOLDERS.templates}/vocab.md`, PLACEHOLDER_TEMPLATE);
		await form(ui, "new-vocab", [["title", "のみもの"]]);
		await ui.click("form", "Create");
		await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes("placeholder")), "the unknown-placeholder notice");
	},
	"notices:updates": async (ui) => {
		await olderTemplate(ui, "kanji", false);
		await ui.eval(`app.plugins.plugins.manabi.services.templates.notifyUpdatesOnce().then(() => true)`);
		await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes("newer templates")), "the template-updates notice");
	},
	"notices:no-link-at-cursor": async (ui) => {
		await ui.open(SHARED.diary, "live");
		const line = SHARED.diaryLines.indexOf(SHARED_TERM_LINES.none);
		await ui.eval(setCursorSnippet(line, 2));
		await ui.command("manabi:show-link-targets");
		await ui.until(() => ui.notices(), (n) => n.includes("No automatic link at the cursor."), "the no-link-at-cursor notice");
	},
	"notices:toolarge": async (ui) => {
		await ui.vaultSwap(LARGE_NOTE, largeNote());
		await ui.open(LARGE_NOTE, "live");
		await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes("500 KB")), "the 500 KB notice");
	},
};

/**
 * States captured at the device's base viewport instead of growing it to
 * their content: the 500 KB note is long on purpose, and its notice is what
 * the state shows.
 */
export const CAPTURE_FIT: Readonly<Record<string, "none">> = {
	"notices:toolarge": "none",
	// The strip and the menu are fixed at the word's position when shown: a taller viewport moves the note under them, and the menu closes on resize.
	"linker:strip": "none",
	"linker:strip-preview": "none",
	"linker:menu": "none",
	"linker:word-types-strip": "none",
};

/**
 * Mockup states the screenshot run does not reach, with the reason: keyed
 * `screen:state` (every device) or `screen:state@device` (that device only;
 * the state keeps its scenario for the others).
 */
export const UNREACHABLE: Record<string, string> = {
	"vocab:index":
		"The index starts building in onload (the layout is ready) and is done within milliseconds on the screenshot vault; holding it would need patching window.setTimeout or workspace.layoutReady app-wide. Manual capture / mockup-only review.",
	"chapter:loading": "Same as vocab:index: the index-loading state cannot be held without app-wide patches. Manual capture / mockup-only review.",
	"panel:loading": "Same as vocab:index: the index-loading state cannot be held without app-wide patches. Manual capture / mockup-only review.",
	"settings:reviews-collide": "Needs Spaced Repetition's Tags to review set to the tag root; compare by hand.",
	"linker:hover@mobile": "Phones have no hover; Obsidian's page preview needs a pointer. Desktop capture covers AC-10.4.",
	"linker:strip-preview@mobile": "Phones have no hover, so Obsidian's page preview of a strip entry needs a pointer (tapping an entry opens it). Desktop capture covers spec 005 AC-2.4.",
	"linker:strip-below":
		"The strip goes below the word only when the view has no room above it (TargetStrip.place measures from the top edge of the word's .view-content). The screenshot vault's diary is eight lines long, so Reading view cannot scroll さん to the top of the view, and below the inline title the strip still fits above it. Mockup-only review; unit tests cover the flip.",
	"linker:word-types-hover@mobile": "Phones have no hover; Obsidian's page preview needs a pointer. Desktop capture covers the hover colour (spec 006 AC-1.6).",
};

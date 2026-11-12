/**
 * How the screenshot run (test/live/screenshots.test.ts, ADR-15) brings
 * real Obsidian into each mockup screen and state: one scenario per
 * reachable `screen:state` of the mockup registry, run on the shared
 * screenshot vault, and the states that cannot be reached without contrived
 * setup, each with the reason. test/live-unit/mockups.test.ts checks that
 * both lists together cover the registry exactly.
 *
 * A scenario leaves Obsidian showing the state and may return a cleanup that
 * undoes its vault or settings changes, so the next device pass starts the same.
 */

import { Driver, MOD } from "./driver";
import { LIVE_FOLDERS, bookNote, chapterNote, chapterTags, dataFile, grammarNote, kanjiNote, linkerSampleNote, note, vocabNote } from "./fixtures";
import { lit } from "./page";

export type Cleanup = () => Promise<void>;
export type Scenario = (ui: Driver) => Promise<Cleanup | void>;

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

/** The shared vault of the screenshot run: set up, short folders, one note per view the mockups show. */
export function screenshotVaultFiles(): Record<string, string> {
	return {
		...dataFile(),
		...Object.fromEntries([KAKU, YOMU, IKU, AKAI, GAKUSEI, HANASU, BROKEN, kanjiNote("学"), grammarNote("〜ている"), BOOK, CHAPTER_1, CHAPTER_2, CHAPTER_3, EMPTY_BOOK, COLLECTION, HOME, SENTENCES, OTHER, SAMPLE]),
	};
}

/** A note over the 500 KB linker limit, generated at run time. */
const LARGE_NOTE = "Notes/Large.md";
const largeNote = (): string => `# Large\n\n${"学生が本を読む。\n".repeat(30_000)}`;

// ── Steps ─────────────────────────────────────────────────────────────

async function form(ui: Driver, command: string, fields: Array<[string, string | boolean]> = []): Promise<void> {
	await ui.command(`manabi:${command}`);
	await ui.untilForm((f) => "title" in f.fields || "ja" in f.fields, `the ${command} form`);
	for (const [id, value] of fields) await ui.setField(id, value);
	await new Promise((r) => setTimeout(r, 300));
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
	await new Promise((r) => setTimeout(r, 500));
}

async function settingsAt(ui: Driver, rowName?: RegExp): Promise<void> {
	await ui.eval(`(() => { app.setting.open(); app.setting.openTabById("manabi"); return true; })()`);
	await ui.untilTrue(`document.querySelector(".modal.mod-settings .setting-item") !== null`, "Manabi's settings");
	if (rowName === undefined) return;
	await ui.eval(`(() => {
		const re = new RegExp(${lit(rowName.source)}, ${lit(rowName.flags)});
		const row = [...document.querySelectorAll(".modal.mod-settings .setting-item")].find((r) => re.test(r.querySelector(".setting-item-name")?.textContent ?? ""));
		row?.scrollIntoView({ block: "center" });
		return !!row;
	})()`);
}

async function viewNote(ui: Driver, notePath: string): Promise<void> {
	await ui.open(notePath, "preview");
	await new Promise((r) => setTimeout(r, 800));
}

/** Selects line `line` of the active editor (whole line). */
async function selectLine(ui: Driver, line: number): Promise<void> {
	await ui.eval(`(() => { const e = app.workspace.activeLeaf.view.editor; e.focus(); e.setSelection({ line: ${lit(line)}, ch: 0 }, { line: ${lit(line)}, ch: e.getLine(${lit(line)}).length }); return true; })()`);
}

const BROKEN_TEMPLATE = "---\ntags: [unclosed\n---\n# {{title}}\n";
const PLACEHOLDER_TEMPLATE = "---\ntags: []\n---\n{{meaning_fr}}\n\n```manabi-vocab\n```\n";

async function removeCreated(ui: Driver, paths: string[]): Promise<void> {
	for (const p of paths) await ui.vaultRemove(p);
}

// ── Scenarios ─────────────────────────────────────────────────────────

export const SCENARIOS: Record<string, Scenario> = {
	"vocab:empty": (ui) => form(ui, "new-vocab"),
	"vocab:kana": (ui) => form(ui, "new-vocab", [["title", "たべもの"]]),
	"vocab:kanji": (ui) => form(ui, "new-vocab", [["type", "verb"], ["title", "食べる"], ["reading", "たべる"]]),
	"vocab:ime": async (ui) => {
		await form(ui, "new-vocab");
		await ui.eval(`(() => { const i = document.querySelector('.workspace-leaf.mod-active .mnb-row[data-field="title"] input'); i?.focus(); return !!i; })()`);
		await ui.cdp.imeSetComposition("たべ");
		return async () => void (await ui.cdp.insertText(""));
	},
	"vocab:edited": (ui) => form(ui, "new-vocab", [["title", "たべもの"], ["romaji", "tabemono (food)"]]),
	"vocab:duplicate": (ui) => form(ui, "new-vocab", [["title", "学生"], ["reading", "がくせい"]]),
	"vocab:invalid": (ui) => form(ui, "new-vocab", [["title", "食べる/飲む?"]]),
	"vocab:template": async (ui) => {
		const restore = await ui.vaultSwap(`${LIVE_FOLDERS.templates}/vocab.md`, BROKEN_TEMPLATE);
		await form(ui, "new-vocab", [["title", "のみもの"]]);
		await ui.click("form", "Create");
		await ui.untilForm((f) => f.banners.length > 0, "the template error banner");
		return restore;
	},

	"edit:verb": (ui) => editOf(ui, KAKU[0]),
	"edit:adjective": (ui) => editOf(ui, AKAI[0]),
	"edit:typechange": async (ui) => {
		await editOf(ui, KAKU[0]);
		await ui.setField("type", "noun");
		await ui.untilForm((f) => f.banners.some((b) => b.buttons.includes("Keep forms")), "the keep-forms question");
	},
	"edit:conflict": async (ui) => {
		const original = await ui.vaultPut(KAKU[0], KAKU[1]);
		await editOf(ui, KAKU[0]);
		await ui.setField("meaning_en", "to write (edited in the form)");
		await ui.vaultPut(KAKU[0], KAKU[1].replace("meaning_en: to write", "meaning_en: to write (changed meanwhile)"));
		await new Promise((r) => setTimeout(r, 800));
		await ui.eval(`(() => { app.workspace.setActiveLeaf(app.workspace.getLeavesOfType("manabi-form")[0], { focus: true }); return true; })()`);
		await ui.click("form", "Save");
		await ui.untilForm((f) => f.banners.some((b) => b.buttons.includes("Overwrite")), "the conflict banner");
		return async () => void (await ui.vaultPut(KAKU[0], original ?? KAKU[1]));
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
		await ui.eval(`(() => { const e = app.workspace.activeLeaf.view.editor; e.focus(); e.setCursor({ line: 3, ch: 0 }); return true; })()`);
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
		await ui.withPlugin(`p.settings.romaji.enabled = false`);
		await viewNote(ui, KAKU[0]);
		return () => ui.withPlugin(`p.settings.romaji.enabled = true`);
	},
	"vnote:empty": (ui) => viewNote(ui, IKU[0]),
	"vnote:error": (ui) => viewNote(ui, BROKEN[0]),

	"chapter:normal": (ui) => viewNote(ui, CHAPTER_1[0]),
	"chapter:empty": (ui) => viewNote(ui, CHAPTER_2[0]),
	"chapter:missing": (ui) => viewNote(ui, CHAPTER_3[0]),

	"bnote:normal": (ui) => viewNote(ui, BOOK[0]),
	"bnote:empty": (ui) => viewNote(ui, EMPTY_BOOK[0]),

	"home:filled": (ui) => viewNote(ui, HOME[0]),
	"home:uninit": async (ui) => {
		await ui.withPlugin(`p.data.initState = "dismissed"`);
		await viewNote(ui, HOME[0]);
		return () => ui.withPlugin(`p.data.initState = "done"`);
	},

	"linker:normal": async (ui) => {
		await ui.open(SAMPLE[0], "live");
		await ui.eval(`(() => { const e = app.workspace.activeLeaf.view.editor; e.focus(); e.setCursor({ line: 5, ch: 0 }); return true; })()`);
		await ui.untilTrue(`document.querySelector(".workspace-leaf.mod-active .cm-content a.mnb-auto-link") !== null`, "automatic links");
	},
	"linker:hover": async (ui) => {
		await SCENARIOS["linker:normal"]?.(ui);
		await ui.hover(".workspace-leaf.mod-active .cm-content a.mnb-auto-link", MOD);
		await ui.untilTrue(`document.querySelector(".popover.hover-popover") !== null`, "the hover preview", 4_000);
		await new Promise((r) => setTimeout(r, 600));
		return () => ui.mouseAway();
	},

	"panel:chapter": (ui) => sidePanel(ui, CHAPTER_1[0]),
	"panel:vocab": (ui) => sidePanel(ui, KAKU[0]),
	"panel:other": (ui) => sidePanel(ui, OTHER[0]),

	"settings:general": (ui) => settingsAt(ui),
	"settings:notranslate": (ui) => settingsAt(ui, /translat/i),
	"settings:nosr": (ui) => settingsAt(ui, /spaced repetition/i),
	"settings:templates": async (ui) => {
		await settingsAt(ui, /^Templates$/);
		await ui.eval(`(() => { const row = [...document.querySelectorAll(".modal.mod-settings .setting-item")].find((r) => r.querySelector(".setting-item-name")?.textContent === "Templates"); row?.click(); return !!row; })()`);
		await new Promise((r) => setTimeout(r, 800));
	},

	"modals:picker": async (ui) => {
		await ui.command("manabi:new-any");
		await ui.untilModal("New note");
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

	"notices:first": async (ui) => {
		await ui.withPlugin(`p.data.initState = "never"`);
		await ui.eval(`app.plugins.plugins.manabi.services.checkFirstRun().then(() => true)`);
		await ui.until(() => ui.notices(), (n) => n.length > 0, "the first-run notice");
		return () => ui.withPlugin(`p.data.initState = "done"`);
	},
	"notices:kanji": async (ui) => {
		await form(ui, "new-vocab", [["type", "verb"], ["title", "食べる"], ["reading", "たべる"]]);
		await ui.setCheck("Create kanji note 食", true);
		await ui.click("form", "Create");
		await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes("kanji note")), "the kanji notice");
		return () => removeCreated(ui, [`${LIVE_FOLDERS.vocab}/食べる.md`, `${LIVE_FOLDERS.kanji}/食.md`]);
	},
	"notices:placeholder": async (ui) => {
		const restore = await ui.vaultSwap(`${LIVE_FOLDERS.templates}/vocab.md`, PLACEHOLDER_TEMPLATE);
		await form(ui, "new-vocab", [["title", "のみもの"]]);
		await ui.click("form", "Create");
		await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes("placeholder")), "the unknown-placeholder notice");
		return async () => {
			await restore();
			await removeCreated(ui, [`${LIVE_FOLDERS.vocab}/のみもの.md`]);
		};
	},
	"notices:toolarge": async (ui) => {
		const restore = await ui.vaultSwap(LARGE_NOTE, largeNote());
		await ui.open(LARGE_NOTE, "live");
		await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes("500 KB")), "the 500 KB notice");
		return restore;
	},
};

/** Mockup states the screenshot run does not reach, with the reason. */
export const UNREACHABLE: Record<string, string> = {
	"vocab:pending": "Needs the Translate plugin installed and answering slowly; the harness installs only Manabi (covered by the form unit tests).",
	"vocab:unavailable": "Needs the Translate plugin installed and failing; without the plugin the meaning fields show no translation state.",
	"vocab:failed": "Needs a vault write that fails (disk full, permissions); not reproducible on a healthy temp vault.",
	"vocab:index": "The index of a small vault is ready within milliseconds after load; holding the loading state needs a contrived slow vault.",
	"chapter:loading": "Same as vocab:index: the index-loading state lasts only milliseconds on the screenshot vault.",
	"panel:loading": "Same as vocab:index: the index-loading state lasts only milliseconds on the screenshot vault.",
	"home:welcome": "Needs a vault without any Manabi note; the shared screenshot vault has notes for every other view.",
	"linker:vlinker": "Needs the Virtual Linker plugin installed and enabled; the harness installs only Manabi.",
	"settings:vlinker": "Needs the Virtual Linker plugin installed and enabled.",
	"settings:vlinker-on": "Needs the Virtual Linker plugin installed and enabled.",
	"modals:update": "Needs a template written by an older plugin version (a manifest hash of an older default).",
	"modals:update-mod": "Needs a template written by an older plugin version and then edited.",
	"modals:rollback": "Needs a write that fails after the first created file (the rollback path).",
	"notices:updates": "Needs templates written by an older plugin version (the once-per-version notice).",
};

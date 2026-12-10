/**
 * Commands (T5.3; SDD Internal API Changes, commands table; PRD Features 2,
 * 12, 19, 21): registered on a mock plugin with the real services and run
 * through `app.commands`, which checks availability first.
 */

import { afterEach, describe, expect, it } from "vitest";
import { Notice } from "../__mocks__/obsidian";
import { PLUGIN_ID, choose, commandEnv, pickerRows, settle, type CommandEnv } from "./commandsHarness";
import { BOOK, CH1, book, chapter, tagged, vocabIn } from "./views/fixtures";
import { HANDSOFF_MESSAGE, KIND_IDS } from "../../src/core/schema";
import { SIDE_PANEL_VIEW_TYPE } from "../../src/ui/SidePanelView";

afterEach(() => {
	document.body.empty();
});

const VOCAB = "Vocab/食べる.md";
const KANJI = "Kanji/食.md";

function targets(env: CommandEnv): unknown[] {
	return env.forms().map((f) => f.target());
}

function commands(env: CommandEnv) {
	return env.app.commands.listCommands();
}

function notices(): string[] {
	return Notice._instances.map((n) => n.message);
}

describe("command registry (AC-2.10)", () => {
	it("AC-2.10 registers one command per note type plus new-any, none with a default hotkey", async () => {
		const env = await commandEnv();
		const ids = commands(env).map((c) => c.id);
		for (const kind of KIND_IDS) expect(ids).toContain(`${PLUGIN_ID}:new-${kind}`);
		expect(ids).toContain(`${PLUGIN_ID}:new-any`);
		expect(commands(env).filter((c) => c.hotkeys !== undefined)).toEqual([]);
	});

	it("ids and names name neither the plugin nor the word command; names are unique and sentence case", async () => {
		const env = await commandEnv();
		const list = commands(env);
		for (const c of list) {
			const bare = c.id.slice(PLUGIN_ID.length + 1);
			expect(bare).not.toMatch(/manabi|command/i);
			expect(c.name).not.toMatch(/manabi|command/i);
			expect(c.name.slice(1)).toBe(c.name.slice(1).toLowerCase());
		}
		expect(new Set(list.map((c) => c.name)).size).toBe(list.length);
		expect(list.find((c) => c.id.endsWith(":new-any"))?.name).toBe("New note…");
		expect(list.find((c) => c.id.endsWith(":new-note"))?.name).toBe("New personal note");
	});

	it.each(KIND_IDS.filter((k) => k !== "chapter"))("new-%s opens the create form of that type", async (kind) => {
		const env = await commandEnv();
		expect(await env.run(`new-${kind}`)).toBe(true);
		expect(targets(env)).toEqual([{ mode: "create", kind, context: null }]);
	});

	it("AC-2.10 New note… opens the type picker; the chosen type's form opens", async () => {
		const env = await commandEnv();
		await env.run("new-any");
		await settle();
		expect(pickerRows()).toHaveLength(KIND_IDS.length);
		await choose("Grammar");
		expect(targets(env)).toEqual([{ mode: "create", kind: "grammar", context: null }]);
	});

	it("the active chapter becomes the locked context for types that inherit it, not for books", async () => {
		const env = await commandEnv({ files: { [CH1]: chapter("GenSV1", 1) } });
		await env.openNote(CH1);
		await env.run("new-vocab");
		await env.run("new-book");
		const [vocab, book] = targets(env) as Array<{ kind: string; context: { path: string; chapterCode?: string } | null }>;
		expect(vocab?.context).toMatchObject({ path: CH1, kind: "chapter", chapterCode: "GenSV1C01" });
		expect(book?.context).toBeNull();
	});

	it("#26 new-chapter is offered only while a book or one of its chapters is active", async () => {
		const env = await commandEnv({ files: { [BOOK]: book("GenSV1"), [VOCAB]: vocabIn(null) } });
		expect(await env.run("new-chapter")).toBe(false);
		await env.openNote(VOCAB);
		expect(await env.run("new-chapter")).toBe(false);
		expect(env.forms()).toEqual([]);
	});

	it("#26 new-chapter on a book note opens the chapter form with that book", async () => {
		const env = await commandEnv({ files: { [BOOK]: book("GenSV1") } });
		await env.openNote(BOOK);
		expect(await env.run("new-chapter")).toBe(true);
		const [form] = targets(env) as Array<{ kind: string; context: { path: string; kind: string; bookCode: string } | null }>;
		expect(form).toMatchObject({ mode: "create", kind: "chapter", context: { path: BOOK, kind: "book", bookCode: "GenSV1" } });
	});

	it("#26 new-chapter on a chapter note opens the chapter form with the chapter's book", async () => {
		const env = await commandEnv({ files: { [BOOK]: book("GenSV1"), [CH1]: chapter("GenSV1", 1) } });
		await env.openNote(CH1);
		expect(await env.run("new-chapter")).toBe(true);
		const [form] = targets(env) as Array<{ context: { path: string; kind: string } | null }>;
		expect(form?.context).toMatchObject({ path: BOOK, kind: "book" });
	});

	it("unloading the plugin removes every command", async () => {
		const env = await commandEnv();
		env.plugin._runCleanup();
		expect(commands(env)).toEqual([]);
	});
});

describe("edit-vocab", () => {
	it("is available only on an indexed vocab note and opens its edit form", async () => {
		const env = await commandEnv({ files: { [VOCAB]: vocabIn(null, { reading: "たべる" }, "verb"), [KANJI]: tagged("kanji", []) } });
		expect(await env.run("edit-vocab")).toBe(false);
		await env.openNote(KANJI);
		expect(await env.run("edit-vocab")).toBe(false);
		await env.openNote(VOCAB);
		expect(await env.run("edit-vocab")).toBe(true);
		expect(targets(env)).toEqual([{ mode: "edit", path: VOCAB }]);
	});

	it("is unavailable while the index builds", async () => {
		const env = await commandEnv({ files: { [VOCAB]: vocabIn(null) }, indexReady: false });
		await env.openNote(VOCAB);
		expect(env.index.state).toBe("building");
		expect(await env.run("edit-vocab")).toBe(false);
	});

	it("is unavailable for a vocab note the index does not hold yet", async () => {
		const env = await commandEnv();
		env.app.metadataCache._withhold(VOCAB);
		await env.app.vault.createFolder("Vocab");
		await env.app.vault.create(VOCAB, vocabIn(null));
		await settle(6);
		await env.openNote(VOCAB);
		expect(await env.run("edit-vocab")).toBe(false);
		expect(env.forms()).toEqual([]);
	});
});

describe("toggle-review-tag (RV-3)", () => {
	const GRAMMAR = "Grammar/てもいい.md";
	const BOOK_NOTE = "Books/Genki Vol 1.md";

	function tagsOf(env: CommandEnv, path: string): string {
		return /^tags: .*$/m.exec(env.app.vault.contentOf(path) ?? "")?.[0] ?? "";
	}

	it("is registered as Toggle review tag without a hotkey", async () => {
		const env = await commandEnv();
		expect(commands(env).find((c) => c.id === `${PLUGIN_ID}:toggle-review-tag`)).toMatchObject({ name: "Toggle review tag" });
	});

	it("RV-3.1 adds the review tags to the active note and names them in a notice", async () => {
		const env = await commandEnv({ files: { [VOCAB]: vocabIn("GenSV1C03") } });
		await env.openNote(VOCAB);
		expect(await env.run("toggle-review-tag")).toBe(true);
		expect(notices()).toContain("Added review tags: #fukushuu/vocab/noun, #fukushuu/chapter/gensv1c03");
		expect(env.app.vault.contentOf(VOCAB)).toContain("fukushuu/vocab/noun");
	});

	it("RV-3.2 removes every review tag; sr properties and the body stay", async () => {
		const text = tagged("grammar", ["fukushuu", "fukushuu/grammar", "fukushuu/own"], { "sr-due": "2026-12-01", "sr-interval": 3, "sr-ease": 250 });
		const env = await commandEnv({ files: { [GRAMMAR]: text } });
		await env.openNote(GRAMMAR);
		await env.run("toggle-review-tag");
		expect(notices()).toContain("Removed review tags: #fukushuu, #fukushuu/grammar, #fukushuu/own");
		const after = env.app.vault.contentOf(GRAMMAR) ?? "";
		expect(after).not.toContain("fukushuu");
		expect(after).toMatch(/sr-due: "?2026-12-01"?/);
		expect(after).toContain("sr-interval: 3");
		expect(after).toContain("sr-ease: 250");
		expect(after.endsWith("---\nBody\n")).toBe(true);
	});

	it("RV-3.3 is not offered without an active note, for other kinds, or while the index builds", async () => {
		const env = await commandEnv({ files: { [BOOK_NOTE]: tagged("book", []), [GRAMMAR]: tagged("grammar", []) } });
		expect(await env.run("toggle-review-tag")).toBe(false);
		await env.openNote(BOOK_NOTE);
		expect(await env.run("toggle-review-tag")).toBe(false);
		await env.openNote(GRAMMAR);
		expect(await env.run("toggle-review-tag")).toBe(true);

		const building = await commandEnv({ files: { [GRAMMAR]: tagged("grammar", []) }, indexReady: false });
		await building.openNote(GRAMMAR);
		expect(building.index.state).toBe("building");
		expect(await building.run("toggle-review-tag")).toBe(false);
	});

	it.each(["vocab", "kanji", "grammar", "note"])("RV-3.3 is offered on an indexed %s note", async (kind) => {
		const path = `${kind}-note.md`;
		const env = await commandEnv({ files: { [path]: kind === "vocab" ? vocabIn(null) : tagged(kind, []) } });
		await env.openNote(path);
		expect(await env.run("toggle-review-tag")).toBe(true);
	});

	it("RV-3.4 is not offered while reviews are off; offered while only the kind is off", async () => {
		const off = await commandEnv({ files: { [GRAMMAR]: tagged("grammar", []) }, settings: { reviews: { enabled: false, tag: "fukushuu", kinds: { vocab: true, kanji: true, grammar: true, note: true } } } });
		await off.openNote(GRAMMAR);
		expect(await off.run("toggle-review-tag")).toBe(false);

		const kindOff = await commandEnv({ files: { [GRAMMAR]: tagged("grammar", []) }, settings: { reviews: { enabled: true, tag: "fukushuu", kinds: { vocab: true, kanji: true, grammar: false, note: true } } } });
		await kindOff.openNote(GRAMMAR);
		expect(await kindOff.run("toggle-review-tag")).toBe(true);
		expect(notices()).toContain("Added review tags: #fukushuu/grammar");
	});

	it("RV-3.5 a failing write leaves the note unchanged and a notice gives the reason", async () => {
		const env = await commandEnv({ files: { [GRAMMAR]: tagged("grammar", []) } });
		await env.openNote(GRAMMAR);
		const before = env.app.vault.contentOf(GRAMMAR);
		env.app.vault.failNext("process", new Error("bad indentation"));
		await env.run("toggle-review-tag");
		expect(env.app.vault.contentOf(GRAMMAR)).toBe(before);
		expect(notices().some((m) => m.startsWith("The note was not changed") && m.includes("bad indentation"))).toBe(true);
	});

	it("refuses a handsoff note with a notice", async () => {
		const env = await commandEnv({ files: { [GRAMMAR]: tagged("grammar", ["handsoff"]) } });
		await env.openNote(GRAMMAR);
		const before = tagsOf(env, GRAMMAR);
		await env.run("toggle-review-tag");
		expect(notices()).toContain(HANDSOFF_MESSAGE);
		expect(tagsOf(env, GRAMMAR)).toBe(before);
	});
});

describe("add-example-sentence (AC-12.1)", () => {
	const TEXT = "Notes\n毎朝パンを食べます。\nEnd";

	it("AC-12.1 opens the sentence form with the selection as the Japanese line", async () => {
		const env = await commandEnv({ files: { [VOCAB]: TEXT } });
		const note = await env.openNote(VOCAB);
		note.editor.setSelection({ line: 1, ch: 0 }, { line: 1, ch: 10 });
		expect(await env.run("add-example-sentence")).toBe(true);
		expect(targets(env)).toEqual([{ mode: "sentence", path: VOCAB, text: "毎朝パンを食べます。", from: { line: 1, ch: 0 }, to: { line: 1, ch: 10 } }]);
		const h = env.h(env.forms()[0]!);
		expect((h.getByLabel("Japanese") as HTMLInputElement).value).toBe("毎朝パンを食べます。");
	});

	it("confirming replaces the selection; the Japanese line is the selected text verbatim", async () => {
		const env = await commandEnv({ files: { [VOCAB]: TEXT } });
		const note = await env.openNote(VOCAB);
		note.editor.setSelection({ line: 1, ch: 0 }, { line: 1, ch: 10 });
		await env.run("add-example-sentence");
		const h = env.h(env.forms()[0]!);
		h.type(h.getByLabel("English") as HTMLInputElement, "I eat bread every morning.");
		await submit(env);
		const lines = note.editor.getValue().split("\n");
		expect(lines[0]).toBe("Notes");
		expect(lines.filter((l) => l.includes("毎朝パンを食べます。"))).toHaveLength(1);
		expect(lines.some((l) => l.includes("I eat bread every morning."))).toBe(true);
		expect(lines.at(-1)).toBe("End");
	});

	it("without a selection the lines go on their own block at the cursor, set off by blank lines", async () => {
		const env = await commandEnv({ files: { [VOCAB]: "Before\nAfter" } });
		const note = await env.openNote(VOCAB);
		note.editor.setCursor({ line: 0, ch: 6 });
		await env.run("add-example-sentence");
		const h = env.h(env.forms()[0]!);
		h.type(h.getByLabel("Japanese") as HTMLInputElement, "猫です。");
		await submit(env);
		const lines = note.editor.getValue().split("\n");
		expect(lines.slice(0, 2)).toEqual(["Before", ""]);
		expect(lines[2]).toContain("猫です。");
		expect(lines.slice(-2)).toEqual(["", "After"]);
	});
});

async function submit(env: CommandEnv): Promise<void> {
	const h = env.h(env.forms()[0]!);
	h.click(h.query<HTMLButtonElement>(".mnb-form-actions .mod-cta")!);
	await settle(6);
}

describe("create vocab from selection (AC-19.1)", () => {
	it("AC-19.1 opens the vocab form with the selection as title", async () => {
		const env = await commandEnv({ files: { "Notes/text.md": "今日は 食べる 日" } });
		const note = await env.openNote("Notes/text.md");
		note.editor.setSelection({ line: 0, ch: 3 }, { line: 0, ch: 8 });
		expect(await env.run("create-vocab-from-selection")).toBe(true);
		expect(targets(env)).toEqual([{ mode: "create", kind: "vocab", context: null, prefill: { title: "食べる" } }]);
	});

	it("is unavailable without a selection, for whitespace and for several lines", async () => {
		const env = await commandEnv({ files: { "Notes/text.md": "食べる\n飲む\n   " } });
		const note = await env.openNote("Notes/text.md");
		expect(await env.run("create-vocab-from-selection")).toBe(false);
		note.editor.setSelection({ line: 2, ch: 0 }, { line: 2, ch: 3 });
		expect(await env.run("create-vocab-from-selection")).toBe(false);
		note.editor.setSelection({ line: 0, ch: 0 }, { line: 1, ch: 2 });
		expect(await env.run("create-vocab-from-selection")).toBe(false);
	});
});

describe("create kanji from selection (AC-19.2)", () => {
	it("AC-19.2 is offered only while the selection is exactly one kanji", async () => {
		const env = await commandEnv({ files: { "Notes/text.md": "食べる 々" } });
		const note = await env.openNote("Notes/text.md");
		note.editor.setSelection({ line: 0, ch: 0 }, { line: 0, ch: 3 });
		expect(await env.run("create-kanji-from-selection")).toBe(false);
		note.editor.setSelection({ line: 0, ch: 4 }, { line: 0, ch: 5 });
		expect(await env.run("create-kanji-from-selection")).toBe(false);
		note.editor.setSelection({ line: 0, ch: 0 }, { line: 0, ch: 1 });
		expect(await env.run("create-kanji-from-selection")).toBe(true);
		expect(targets(env)).toEqual([{ mode: "create", kind: "kanji", context: null, prefill: { title: "食" } }]);
	});
});

describe("insert placeholder (AC-21.1)", () => {
	const files = { "Templates/vocab.md": "---\n---\nA  B", "Templates/chapter.new.md": "", "Templates/readme.md": "", "Notes/vocab.md": "" };

	it("is unavailable outside the template folder and for files that are not templates", async () => {
		const env = await commandEnv({ files });
		await env.openNote("Notes/vocab.md");
		expect(await env.run("insert-placeholder")).toBe(false);
		await env.openNote("Templates/readme.md");
		expect(await env.run("insert-placeholder")).toBe(false);
	});

	it("AC-21.1 lists the template's placeholders and inserts the chosen one at the cursor", async () => {
		const env = await commandEnv({ files });
		const note = await env.openNote("Templates/vocab.md");
		note.editor.setCursor({ line: 2, ch: 2 });
		expect(await env.run("insert-placeholder")).toBe(true);
		await settle();
		const names = pickerRows().map((r) => r.querySelector(".mnb-placeholder-name")?.textContent);
		expect(names).toEqual(env.deps.templates.placeholders("vocab").map((p) => `{{${p.name}}}`));
		await choose("{{reading}}");
		expect(note.editor.getValue()).toBe("---\n---\nA {{reading}} B");
	});

	it("a saved new default (.new.md) counts as its template", async () => {
		const env = await commandEnv({ files });
		await env.openNote("Templates/chapter.new.md");
		expect(await env.run("insert-placeholder")).toBe(true);
		await settle();
		expect(pickerRows()).toHaveLength(env.deps.templates.placeholders("chapter").length);
	});
});

describe("other commands", () => {
	it("initialize-vault and check-template-updates start their dialogs", async () => {
		const env = await commandEnv();
		await env.run("initialize-vault");
		await env.run("check-template-updates");
		expect([env.initializeCalls(), env.updateCalls()]).toEqual([1, 1]);
	});

	it("validate-templates reports the result in a notice and writes nothing", async () => {
		const env = await commandEnv();
		const writes = env.app.vault.writeLog.length;
		await env.run("validate-templates");
		expect(notices().some((m) => /templates (are valid|have problems)/.test(m))).toBe(true);
		expect(env.app.vault.writeLog.length).toBe(writes);
	});

	it("open-side-panel opens the side panel", async () => {
		const env = await commandEnv();
		await env.run("open-side-panel");
		expect(env.app.workspace.getLeavesOfType(SIDE_PANEL_VIEW_TYPE)).toHaveLength(1);
	});

	it("open-home opens the home note, or points to the initialize command when it is missing", async () => {
		const env = await commandEnv();
		await env.run("open-home");
		expect(notices()).toContain("The home note does not exist yet. Run the initialize vault command.");
		await env.app.vault.create("Manabi.md", "home");
		await env.run("open-home");
		expect(env.openNotes()).toEqual(["Manabi.md"]);
	});
});

// Spec 006 word type colours: PRD AC-6.1, SDD-16.
describe("toggle-word-type-colours", () => {
	it("is named Toggle word type colours", async () => {
		const env = await commandEnv();
		expect(commands(env).find((c) => c.id === `${PLUGIN_ID}:toggle-word-type-colours`)?.name).toBe("Toggle word type colours");
	});

	it("flips the main switch and saves; running it twice restores the state", async () => {
		const env = await commandEnv();
		const before = env.settings.linker.wordTypes.enabled;
		const types = structuredClone(env.settings.linker.wordTypes.verb);

		expect(await env.run("toggle-word-type-colours")).toBe(true);
		expect(env.settings.linker.wordTypes.enabled).toBe(!before);
		expect(env.saves()).toBe(1);

		await env.run("toggle-word-type-colours");
		expect(env.settings.linker.wordTypes.enabled).toBe(before);
		expect(env.settings.linker.wordTypes.verb).toEqual(types);
		expect(env.saves()).toBe(2);
	});

	it("is unavailable and changes nothing while the settings are read-only", async () => {
		const env = await commandEnv();
		env.setReadOnly(true);
		const before = env.settings.linker.wordTypes.enabled;

		expect(await env.run("toggle-word-type-colours")).toBe(false);
		expect(env.settings.linker.wordTypes.enabled).toBe(before);
		expect(env.saves()).toBe(0);
	});
});

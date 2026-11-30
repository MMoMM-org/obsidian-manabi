/**
 * Folder and editor menus, the ribbon icon and the view action "Add example
 * sentence" (T5.3; PRD AC-2.11, AC-22.1; SDD User Interface & UX, entry points).
 */

import { afterEach, describe, expect, it } from "vitest";
import { choose, commandEnv, pickerRows, settle, type CommandEnv } from "./commandsHarness";
import { createAddExampleSentence } from "../../src/ui/commands";

afterEach(() => {
	document.body.empty();
});

const HERE = "New Manabi note here";

function firstRow(): string | undefined {
	return pickerRows()[0]?.querySelector(".mnb-picker-label")?.textContent ?? undefined;
}

function targets(env: CommandEnv): unknown[] {
	return env.forms().map((f) => f.target());
}

describe("folder menu (AC-2.11)", () => {
	const files = { "Vocab/Verbs/a.md": "", "Books/Genki/b.md": "", "Elsewhere/c.md": "" };

	it("AC-2.11 New Manabi note here opens the type picker with the folder's type pre-selected", async () => {
		const env = await commandEnv({ files });
		env.fileMenu("Vocab/Verbs")._click(HERE);
		await settle();
		expect(firstRow()).toBe("Vocab");
		await choose("Vocab");
		expect(targets(env)).toEqual([{ mode: "create", kind: "vocab", context: null }]);
	});

	it("AC-2.11 the books folder pre-selects book", async () => {
		const env = await commandEnv({ files });
		env.fileMenu("Books/Genki")._click(HERE);
		await settle();
		expect(firstRow()).toBe("Book");
	});

	it("a folder of no type opens the picker in schema order", async () => {
		const env = await commandEnv({ files });
		env.fileMenu("Elsewhere")._click(HERE);
		await settle();
		expect(firstRow()).toBe("Vocab");
		expect(pickerRows()).toHaveLength(8);
	});

	it("AC-5.4 a sub-folder of the notes folder fills the note's folder field; creating saves there with the sub-folder tag", async () => {
		const env = await commandEnv({ files: { "Notes/Ideas/x.md": "" } });
		env.fileMenu("Notes/Ideas")._click(HERE);
		await settle();
		await choose("Note");
		expect(targets(env)).toEqual([{ mode: "create", kind: "note", context: null, prefill: { folder: "Notes/Ideas" } }]);
		const h = env.h(env.forms()[0]!);
		expect(h.query(".mnb-readonly")?.textContent).toBe("Notes/Ideas");
		h.type(h.getByLabel("Title") as HTMLInputElement, "Counting");
		h.click(h.query<HTMLButtonElement>(".mnb-form-actions .mod-cta")!);
		await settle(8);
		const created = env.app.vault.getFileByPath("Notes/Ideas/Counting.md");
		expect(created).not.toBeNull();
		expect(await env.app.vault.read(created!)).toMatch(/manabi\/note\/ideas/);
	});

	it("AC-5.4 a folder outside the notes folder gives the note no folder prefill", async () => {
		const env = await commandEnv({ files: { "Elsewhere/c.md": "", "Notesy/d.md": "" } });
		for (const folder of ["Elsewhere", "Notesy"]) {
			env.fileMenu(folder)._click(HERE);
			await settle();
			await choose("Note");
		}
		const plain = { mode: "create", kind: "note", context: null };
		expect(targets(env)).toEqual([plain, plain]);
	});

	it("AC-5.4 the notes folder itself fills the folder field", async () => {
		const env = await commandEnv({ files: { "Notes/x.md": "" } });
		env.fileMenu("Notes")._click(HERE);
		await settle();
		await choose("Note");
		expect(targets(env)).toEqual([{ mode: "create", kind: "note", context: null, prefill: { folder: "Notes" } }]);
	});

	it("a type without a folder field gets no folder prefill", async () => {
		const env = await commandEnv({ files: { "Notes/Ideas/x.md": "" } });
		env.fileMenu("Notes/Ideas")._click(HERE);
		await settle();
		await choose("Vocab");
		expect(targets(env)).toEqual([{ mode: "create", kind: "vocab", context: null }]);
	});

	it("files get no menu item", async () => {
		const env = await commandEnv({ files });
		expect(env.fileMenu("Elsewhere/c.md").items.map((i) => i.title)).not.toContain(HERE);
	});
});

describe("editor menu", () => {
	it("offers the selection items only with a selection, the kanji item only for one kanji", async () => {
		const env = await commandEnv({ files: { "Notes/t.md": "食べる" } });
		const note = await env.openNote("Notes/t.md");
		expect(env.editorMenu(note).items.map((i) => i.title)).toEqual([]);
		note.editor.setSelection({ line: 0, ch: 0 }, { line: 0, ch: 3 });
		expect(env.editorMenu(note).items.map((i) => i.title)).toEqual(["Create vocab from selection", "Add example sentence"]);
		note.editor.setSelection({ line: 0, ch: 0 }, { line: 0, ch: 1 });
		const menu = env.editorMenu(note);
		expect(menu.items.map((i) => i.title)).toEqual(["Create vocab from selection", "Create kanji from selection", "Add example sentence"]);
		menu._click("Create kanji from selection");
		await settle(6);
		expect(targets(env)).toEqual([{ mode: "create", kind: "kanji", context: null, prefill: { title: "食" } }]);
	});
});

describe("ribbon (AC-22.1)", () => {
	function icons(env: CommandEnv): HTMLElement[] {
		return env.plugin.addRibbonIcon.mock.results.map((r) => r.value as HTMLElement).filter((el) => el.isShown());
	}

	it("AC-22.1 with the setting on, one icon opens the type picker", async () => {
		const env = await commandEnv();
		expect(icons(env)).toHaveLength(1);
		expect(icons(env)[0]?.getAttribute("aria-label")).toBe("New note");
		icons(env)[0]?.click();
		await settle();
		expect(pickerRows()).toHaveLength(8);
	});

	it("AC-22.1 with the setting off no icon is shown; sync follows the setting", async () => {
		const env = await commandEnv({ settings: { ribbon: false } });
		expect(icons(env)).toEqual([]);
		env.settings.ribbon = true;
		env.ribbon.sync();
		expect(icons(env)).toHaveLength(1);
		env.settings.ribbon = false;
		env.ribbon.sync();
		expect(icons(env)).toEqual([]);
		env.settings.ribbon = true;
		env.ribbon.sync();
		expect(icons(env)).toHaveLength(1);
	});
});

describe("view action Add example sentence", () => {
	const VOCAB = "Vocab/食べる.md";
	const NOTE = ["---", "tags: [manabi/vocab/verb]", "---", "## Example sentences", "", "First line", "", "## Notes", "Body"].join("\n");

	async function confirm(env: CommandEnv, japanese: string): Promise<void> {
		const h = env.h(env.forms()[0]!);
		h.type(h.getByLabel("Japanese") as HTMLInputElement, japanese);
		h.click(h.query<HTMLButtonElement>(".mnb-form-actions .mod-cta")!);
		await settle(6);
	}

	function editorText(env: CommandEnv): string {
		const leaf = env.app.workspace.getLeavesOfType("markdown")[0];
		return (leaf?.view as unknown as { editor: { getValue(): string } }).editor.getValue();
	}

	it("opens the note when needed and inserts at the end of the Example sentences section, ignoring the cursor", async () => {
		const env = await commandEnv({ files: { [VOCAB]: NOTE } });
		createAddExampleSentence(env.services)(VOCAB);
		await settle(6);
		expect(env.openNotes()).toEqual([VOCAB]);
		expect(targets(env)).toEqual([{ mode: "sentence", path: VOCAB, text: "", from: { line: 5, ch: 10 }, to: { line: 5, ch: 10 } }]);
		await confirm(env, "猫です。");
		const lines = editorText(env).split("\n");
		expect(lines[5]).toBe("First line");
		expect(lines[6]).toBe("");
		expect(lines[7]).toContain("猫です。");
		expect(lines.indexOf("## Notes")).toBeGreaterThan(7);
	});

	it("reuses the open note and inserts at the end of the note without that section", async () => {
		const env = await commandEnv({ files: { [VOCAB]: "Intro\nLast" } });
		const note = await env.openNote(VOCAB);
		note.editor.setCursor({ line: 0, ch: 0 });
		createAddExampleSentence(env.services)(VOCAB);
		await settle(6);
		expect(env.openNotes()).toEqual([VOCAB]);
		await confirm(env, "猫です。");
		const lines = note.editor.getValue().split("\n");
		expect(lines.slice(0, 3)).toEqual(["Intro", "Last", ""]);
		expect(lines[3]).toContain("猫です。");
	});
});

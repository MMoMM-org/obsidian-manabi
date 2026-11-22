/**
 * NoteEditor on kinds whose file name is not the title (#18): a chapter is
 * named `<code>C<NN> - <title>`, an exercise `<chapter code> - <title>`.
 * Opening reads the title without that prefix (and the chapter's number),
 * so an unchanged save keeps the file and a title change renames to the
 * same pattern.
 */

import { describe, expect, it } from "vitest";
import { makeApp } from "../helpers/makeApp";
import { settingsWith } from "../kinds/fixtures";
import { createPluginShim } from "../../src/adapters/PluginShim";
import type { Value } from "../../src/core/types";
import { chapterKind } from "../../src/kinds/chapter";
import { exerciseKind } from "../../src/kinds/exercise";
import { createRegistry } from "../../src/kinds/registry";
import { NoteEditor, type OpenedNote, type OpenResult } from "../../src/services/NoteEditor";

const CHAPTER = "Books/Gen1C03 - Shopping.md";
const EXERCISE = "Exercises/Gen1C03 - Drill A.md";

const files = {
	[CHAPTER]: `---\ntags:\n  - manabi/chapter\n  - manabi/book/gen1\n  - manabi/chapter/gen1c03\nbook_code: Gen1\nchapter_no: 3\nchapter_code: Gen1C03\ndescription: a chapter\n---\nChapter body.\n`,
	[EXERCISE]: `---\ntags:\n  - manabi/exercise\n  - manabi/book/gen1\n  - manabi/chapter/gen1c03\nbook_code: Gen1\nchapter_code: Gen1C03\nchapter: "[[Gen1C03 - Shopping]]"\ndescription: an exercise\n---\nExercise body.\n`,
};

function setup() {
	const app = makeApp({ files });
	const settings = settingsWith();
	const kinds = createRegistry({ chapter: chapterKind, exercise: exerciseKind });
	const editor = new NoteEditor({ app: app as never, kinds, shim: createPluginShim(app as never), settings: () => settings });
	return { app, editor };
}

function opened(res: OpenResult): OpenedNote {
	if ("readOnly" in res) throw new Error("expected an editable note");
	return res;
}

async function openAndSave(path: string, change: Record<string, Value | undefined>) {
	const s = setup();
	const note = opened(await s.editor.open(s.app.vault.getFileByPath(path) as never));
	const result = await s.editor.save(note, { ...note.values, ...change }, { overwrite: false });
	return { ...s, note, result };
}

describe("NoteEditor on code-named kinds (#18)", () => {
	it("open reads a chapter's title without the code and its number", async () => {
		const { note } = await openAndSave(CHAPTER, {});
		expect(note.values["title"]).toBe("Shopping");
		expect(note.values["chapter_no"]).toBe(3);
	});

	it("an unchanged chapter save succeeds and writes nothing", async () => {
		const { app, result } = await openAndSave(CHAPTER, {});
		expect(result).toEqual({ ok: true });
		expect(app.vault.writeLog).toEqual([]);
		expect(app.vault.getFileByPath(CHAPTER)).not.toBeNull();
	});

	it("a chapter description edit keeps the file name", async () => {
		const { app, result } = await openAndSave(CHAPTER, { description: "edited" });
		expect(result).toEqual({ ok: true });
		expect(app.vault.getFileByPath(CHAPTER)).not.toBeNull();
	});

	it("a chapter title change renames to <code> - <new title>", async () => {
		const { app, result } = await openAndSave(CHAPTER, { title: "At the store" });
		expect(result).toEqual({ ok: true });
		expect(app.vault.getFileByPath("Books/Gen1C03 - At the store.md")).not.toBeNull();
	});

	it("open reads an exercise's title without the chapter code; an unchanged save writes nothing", async () => {
		const { app, note, result } = await openAndSave(EXERCISE, {});
		expect(note.values["title"]).toBe("Drill A");
		expect(result).toEqual({ ok: true });
		expect(app.vault.writeLog).toEqual([]);
		expect(app.vault.getFileByPath(EXERCISE)).not.toBeNull();
	});

	it("a file renamed by hand without the prefix keeps its whole name as the title", async () => {
		const s = setup();
		await s.app.fileManager.renameFile(s.app.vault.getFileByPath(CHAPTER) as never, "Books/Shopping.md");
		const note = opened(await s.editor.open(s.app.vault.getFileByPath("Books/Shopping.md") as never));
		expect(note.values["title"]).toBe("Shopping");
	});
});

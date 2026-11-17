/** Exercise kind (PRD AC-6.6, AC-6.7; SDD exercise row). */

import { describe, expect, it } from "vitest";
import { PROP } from "../../src/core/schema";
import type { FieldDef } from "../../src/core/types";
import { inheritedProps } from "../../src/kinds/context";
import { BOOK_FOLDER_FIELD, exerciseKind } from "../../src/kinds/exercise";
import { PREVIEW_FIELD, TITLE_FIELD } from "../../src/kinds/shared";
import { fieldOf, formFor, tracedIndex } from "./bookIndex";
import { chapterContext, settingsWith } from "./fixtures";

const settings = settingsWith();
const kind = exerciseKind(settings);
const EXERCISES = settings.folders.exercises;

function suggest(field: FieldDef, values: Record<string, string>): string[] {
	if (field.type !== "combobox") throw new Error(`${field.id} is not a combobox`);
	const ix = tracedIndex();
	return field.suggest(formFor(kind, settings, { index: ix, values }).state(), ix);
}

function chosen(book: string, chapter: string) {
	const store = formFor(kind, settings);
	store.set(PROP.bookCode, book);
	store.set(PROP.chapterCode, chapter);
	store.set(TITLE_FIELD, "Self-introduction drill");
	return store;
}

describe("exerciseKind fields", () => {
	it("AC-6.6 lists book, chapter, title and description in mockup order", () => {
		expect(kind.fields.map((f) => [f.id, f.label, f.group])).toEqual([
			[PROP.bookCode, "Book", "main"],
			[PROP.chapterCode, "Chapter", "main"],
			[TITLE_FIELD, "Title", "main"],
			[PROP.description, "Description", "advanced"],
			[PROP.chapter, "Chapter link", "main"],
			[BOOK_FOLDER_FIELD, "Book folder", "main"],
			[PREVIEW_FIELD, "Preview", "main"],
		]);
	});

	it("keeps the same field ids for any settings", () => {
		const other = exerciseKind(settingsWith({ languages: { english: false }, romaji: { enabled: false } }));
		expect(other.fields.map((f) => f.id)).toEqual(kind.fields.map((f) => f.id));
	});

	it("is the exercise kind in the exercises folder, copying the context banner", () => {
		expect([kind.id, kind.label, kind.icon]).toEqual(["exercise", "Exercise", "pencil"]);
		expect(kind.context).toEqual({ inherit: false, copyBookProperties: true });
		expect(kind.folder.role).toBe("exercises");
		expect(kind.hooks).toBeUndefined();
	});

	it("AC-6.7 copies the banner settings of the context", () => {
		const ctx = chapterContext({ props: { banner: "b.png", icon: "✏️", chapter_no: 1 } });
		expect(inheritedProps(kind, ctx, settings)).toEqual({ banner: "b.png", icon: "✏️" });
	});

	it("hides the chapter link and the folder helper; only the link is written to the note", () => {
		const store = formFor(kind, settings);
		expect(store.flags(PROP.chapter).visible).toBe(false);
		expect(store.flags(BOOK_FOLDER_FIELD).visible).toBe(false);
		expect(fieldOf(kind, PROP.chapter).out).toEqual({ property: PROP.chapter, placeholder: PROP.chapter });
		expect(fieldOf(kind, BOOK_FOLDER_FIELD).out).toBeUndefined();
	});
});

describe("exerciseKind book and chapter choice (AC-6.6)", () => {
	it("AC-6.6 book suggests every book code", () => {
		const field = fieldOf(kind, PROP.bookCode);
		expect(field.type === "combobox" && field.allowNew).toBe(false);
		expect(suggest(field, {})).toEqual(["GenSV1", "MSA1", "MWA1"]);
	});

	it("AC-6.6 chapter only suggests chapters of the chosen book", () => {
		const field = fieldOf(kind, PROP.chapterCode);
		expect(field.type === "combobox" && field.allowNew).toBe(false);
		expect(suggest(field, { [PROP.bookCode]: "MSA1" })).toEqual(["MSA1C01", "MSA1C02"]);
		expect(suggest(field, { [PROP.bookCode]: "gensv1" })).toEqual(["GenSV1C00"]);
		expect(suggest(field, {})).toEqual([]);
	});

	it("AC-6.6 shows books as title · code and chapters by their note title", () => {
		const ix = tracedIndex();
		const book = fieldOf(kind, PROP.bookCode);
		const chapter = fieldOf(kind, PROP.chapterCode);
		if (book.type !== "combobox" || chapter.type !== "combobox") throw new Error("not comboboxes");
		expect(book.display?.("GenSV1", ix)).toBe("Genki Vol 1 · GenSV1");
		expect(book.display?.("NOPE", ix)).toBe("NOPE");
		expect(chapter.display?.("GenSV1C00", ix)).toBe(ix.chapterByCode("GenSV1C00")?.title);
		expect(chapter.display?.("NOPE", ix)).toBe("NOPE");
	});

	it("AC-6.6 a chapter of another book is an error at the field", () => {
		const store = chosen("MSA1", "MWA1C01");
		expect(store.errors()[PROP.chapterCode]).toEqual({ code: "chapter", message: "Choose a chapter of MSA1.", severity: "error" });
		expect(store.canSubmit()).toBe(false);
	});

	it("rejects an unknown chapter or book", () => {
		expect(chosen("MSA1", "MSA1C09").errors()[PROP.chapterCode]?.code).toBe("chapter");
		expect(chosen("Nope", "MSA1C01").errors()[PROP.bookCode]).toEqual({ code: "book", message: "Choose an existing book.", severity: "error" });
	});

	it("requires book, chapter and title", () => {
		const store = formFor(kind, settings);
		expect(Object.keys(store.errors()).sort()).toEqual([PROP.bookCode, PROP.chapterCode, TITLE_FIELD].sort());
		expect(chosen("msa1", "msa1c02").canSubmit()).toBe(true);
	});

	it("AC-2.7 a chapter context pre-fills book and chapter", () => {
		const store = formFor(kind, settings, { context: chapterContext() });
		store.set(TITLE_FIELD, "Drill");
		expect(store.state().values[PROP.chapterCode]).toBe("GenSV1C01");
		expect(store.errors()[PROP.chapterCode]?.code).toBe("chapter");
	});
});

describe("exerciseKind link, tags, name and folder", () => {
	it("AC-6.6 links the chosen chapter and follows a change", () => {
		const store = chosen("MSA1", "MSA1C01");
		expect(store.state().values[PROP.chapter]).toBe("[[MSA1C01 - Kotoba]]");
		store.set(PROP.chapterCode, "MSA1C02");
		expect(store.state().values[PROP.chapter]).toBe("[[MSA1C02 - Watashi]]");
		store.set(PROP.bookCode, "MWA1");
		expect(store.state().values[PROP.chapter]).toBeUndefined();
	});

	it("AC-6.6 tags the exercise with its book and chapter", () => {
		const v = { [PROP.bookCode]: "GenSV1", [PROP.chapterCode]: "GenSV1C01" };
		expect(kind.kindTags(v, "manabi")).toEqual(["manabi/exercise", "manabi/book/gensv1", "manabi/chapter/gensv1c01"]);
		expect(kind.kindTags({}, "jp")).toEqual(["jp/exercise"]);
	});

	it("is named <chapter code> - <title>", () => {
		const v = { [PROP.chapterCode]: "GenSV1C01", [TITLE_FIELD]: "Self-introduction drill" };
		expect(kind.filename(v)).toBe("GenSV1C01 - Self-introduction drill");
		expect(kind.filename({ [TITLE_FIELD]: "x" })).toBe("");
		expect(kind.filename({ [PROP.chapterCode]: "GenSV1C01" })).toBe("");
		expect(kind.duplicate(v)).toEqual([{ space: "name", value: "GenSV1C01 - Self-introduction drill", kinds: ["exercise"] }]);
		expect(kind.duplicate({})).toEqual([]);
	});

	it("goes into the book's folder below the exercises folder, as previewed", () => {
		const store = chosen("MSA1", "MSA1C01");
		expect(store.state().values[BOOK_FOLDER_FIELD]).toBe("Marugoto/A1");
		expect(kind.folder.sub?.(store.state().values, null, settings)).toBe("Marugoto/A1");
		const field = fieldOf(kind, PREVIEW_FIELD);
		const text = field.type === "readonly" ? field.compute(store.state(), settings) : "";
		expect(text).toBe(`${EXERCISES}/Marugoto/A1/MSA1C01 - Self-introduction drill.md`);
	});

	it("previews the exercises folder alone before a book is chosen", () => {
		const store = formFor(kind, settings);
		expect(store.state().values[BOOK_FOLDER_FIELD]).toBeUndefined();
		expect(kind.folder.sub?.({}, null, settings)).toBe("");
		const field = fieldOf(kind, PREVIEW_FIELD);
		expect(field.type === "readonly" ? field.compute(store.state(), settings) : "x").toBe(`${EXERCISES}/`);
	});
});

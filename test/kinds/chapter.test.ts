/**
 * Chapter kind (PRD AC-6.4, AC-6.5, AC-6.7; SDD "Chapter numbering" traces
 * gensv1 / msa1 / mwa1 and the stored-0 book).
 */

import { describe, expect, it } from "vitest";
import { HANDSOFF_TAG, PROP } from "../../src/core/schema";
import type { CreatedNote, IndexReader, NoteSummary } from "../../src/core/types";
import { CHAPTER_PREVIEW_FIELD, chapterKind } from "../../src/kinds/chapter";
import { inheritedProps } from "../../src/kinds/context";
import { TITLE_FIELD } from "../../src/kinds/shared";
import { GENKI, MSA1, MWA1, bookNote, chapterNote, contextOf, fieldOf, formFor, tracedIndex, type BookSeed } from "./bookIndex";
import { bookContext, settingsWith } from "./fixtures";

const settings = settingsWith();
const kind = chapterKind(settings);
const BOOKS = settings.folders.books;

function book(ix: IndexReader, seed: BookSeed): NoteSummary {
	const summary = ix.bookByCode(seed.code);
	if (summary === undefined) throw new Error(`no book ${seed.code}`);
	return summary;
}

function formOf(seed: BookSeed, ix = tracedIndex()) {
	return formFor(kind, settings, { index: ix, context: contextOf(book(ix, seed)) });
}

function created(bookCode: string, no: number | string, title = "T"): CreatedNote {
	return { path: `x/${bookCode}.md`, kind: "chapter", values: { [PROP.bookCode]: bookCode, [PROP.chapterNo]: no, [TITLE_FIELD]: title } };
}

describe("chapterKind fields", () => {
	it("AC-6.4 lists book, number, title, description and preview in mockup order", () => {
		expect(kind.fields.map((f) => [f.id, f.label])).toEqual([
			[PROP.bookCode, "Book"],
			[PROP.chapterNo, "Number"],
			[TITLE_FIELD, "Title"],
			[PROP.description, "Description"],
			[CHAPTER_PREVIEW_FIELD, "Preview"],
		]);
		expect(kind.fields.every((f) => f.group === "main")).toBe(true);
	});

	it("keeps the same field ids for any settings", () => {
		const other = chapterKind(settingsWith({ languages: { english: false }, romaji: { enabled: false } }));
		expect(other.fields.map((f) => f.id)).toEqual(kind.fields.map((f) => f.id));
	});

	it("is the chapter kind, requires a book context and copies its banner", () => {
		expect([kind.id, kind.label, kind.icon]).toEqual(["chapter", "Chapter", "bookmark"]);
		expect(kind.context).toEqual({ inherit: false, require: "book", copyBanner: true });
		expect(kind.folder.role).toBe("books");
	});

	it("AC-6.7 copies the book's banner settings through the context", () => {
		const ctx = bookContext({ props: { banner: "img.png", banner_y: 0.4, icon: "📘", book_code: "GenSV1" } });
		expect(inheritedProps(kind, ctx, settings)).toEqual({ banner: "img.png", banner_y: 0.4, icon: "📘" });
	});
});

describe("chapterKind book context", () => {
	it("AC-2.7 shows the locked book as title and code", () => {
		const store = formOf(GENKI);
		const field = fieldOf(kind, PROP.bookCode);
		expect(field.type === "readonly" ? field.compute(store.state(), settings) : "").toBe("Genki Vol 1 · GenSV1");
		expect(store.state().values[PROP.bookCode]).toBe("GenSV1");
		expect(field.out).toEqual({ property: PROP.bookCode, placeholder: PROP.bookCode });
	});

	it("blocks Create without a book context", () => {
		const store = formFor(kind, settings, { values: { [TITLE_FIELD]: "あいさつ", [PROP.chapterNo]: "1" } });
		expect(store.errors()[PROP.bookCode]).toEqual({
			code: "context",
			message: "Create a chapter from its book.",
			severity: "error",
		});
		expect(store.canSubmit()).toBe(false);
		const field = fieldOf(kind, PROP.bookCode);
		expect(field.type === "readonly" ? field.compute(store.state(), settings) : "x").toBe("");
	});

	it("needs no context to edit an existing chapter", () => {
		const store = formFor(kind, settings, { mode: "edit", values: { [PROP.bookCode]: "GenSV1", [TITLE_FIELD]: "あいさつ" } });
		expect(store.errors()[PROP.bookCode]).toBeUndefined();
	});

	it("blocks Create from a chapter context", () => {
		const ctx = { ...bookContext(), kind: "chapter" as const, chapterCode: "GenSV1C00" };
		const store = formFor(kind, settings, { context: ctx, values: { [TITLE_FIELD]: "x" } });
		expect(store.errors()[PROP.bookCode]?.code).toBe("context");
	});
});

describe("chapterKind number default (AC-6.4)", () => {
	it.each([
		["gensv1: chapters {0}, stored 1", GENKI, 1],
		["msa1: chapters {1, 2}, stored \"3\"", MSA1, 3],
		["mwa1: chapters {1, 2}, nothing stored", MWA1, 3],
	])("AC-6.4 %s → %i", (_name, seed, expected) => {
		const store = formOf(seed);
		expect(store.state().values[PROP.chapterNo]).toBe(expected);
		expect(store.flags(PROP.chapterNo).source).toBe("auto");
		expect(store.errors()[PROP.chapterNo]).toBeUndefined();
	});

	it("AC-6.4 a book with no chapters and stored 0 defaults to 0", () => {
		const zero: BookSeed = { path: "Books/Z.md", code: "Zero1", family: "Z", level: "1", next: 0 };
		const ix = tracedIndex([bookNote(zero)]);
		expect(formOf(zero, ix).state().values[PROP.chapterNo]).toBe(0);
	});

	it("falls back to the context's stored next_chapter while the book is not indexed", () => {
		const ctx = bookContext({ bookCode: "Fresh1", props: { [PROP.nextChapter]: "4" } });
		const store = formFor(kind, settings, { context: ctx });
		expect(store.state().values[PROP.chapterNo]).toBe(4);
	});

	it("leaves the number empty without a book context", () => {
		expect(formFor(kind, settings).state().values[PROP.chapterNo]).toBeUndefined();
	});

	it("requires a number", () => {
		const store = formOf(GENKI);
		store.set(PROP.chapterNo, "");
		expect(store.errors()[PROP.chapterNo]?.code).toBe("required");
	});

	it.each(["x", "-1", "1.5", "1e2", "0x1"])("rejects %s as a chapter number", (input) => {
		const store = formOf(GENKI);
		store.set(PROP.chapterNo, input);
		expect(store.errors()[PROP.chapterNo]).toEqual({ code: "number", message: "Enter a whole number, 0 or more.", severity: "error" });
		expect(store.canSubmit()).toBe(false);
	});
});

describe("chapterKind duplicate number (AC-6.5)", () => {
	it("AC-6.5 mwa1: entering 2 warns that chapter 2 exists and still allows Create anyway", () => {
		const store = formOf(MWA1);
		store.set(TITLE_FIELD, "Shigoto");
		store.set(PROP.chapterNo, "2");
		expect(store.errors()[PROP.chapterNo]).toEqual({
			code: "chapter-exists",
			message: "Chapter 2 already exists in this book (MWA1C02 - Kazoku).",
			severity: "warning",
		});
		expect(store.canSubmit()).toBe(true);
	});

	it("AC-6.5 gensv1: entering 0 warns, as in the mockup", () => {
		const store = formOf(GENKI);
		store.set(PROP.chapterNo, " 0 ");
		expect(store.errors()[PROP.chapterNo]?.message).toBe("Chapter 0 already exists in this book (GenSV1C00 - Introduction).");
	});

	it("AC-6.5 mwa1: entering 5 gives no warning", () => {
		const store = formOf(MWA1);
		store.set(PROP.chapterNo, "5");
		expect(store.errors()[PROP.chapterNo]).toBeUndefined();
	});

	it("AC-6.5 finds a chapter by its code when its number is missing", () => {
		const loose = chapterNote("GenSV1", undefined, "GenSV1C07", "Lost");
		const store = formOf(GENKI, tracedIndex([loose]));
		store.set(PROP.chapterNo, "7");
		expect(store.errors()[PROP.chapterNo]?.severity).toBe("warning");
	});

	it("checks duplicates by title and chapter code", () => {
		const v = { [PROP.bookCode]: "MWA1", [PROP.chapterNo]: "5", [TITLE_FIELD]: "Shigoto" };
		expect(kind.duplicate(v)).toEqual([
			{ space: "name", value: "MWA1C05 - Shigoto", kinds: ["chapter"] },
			{ space: "chapterCode", value: "MWA1C05", kinds: ["chapter"] },
		]);
		expect(kind.duplicate({ [TITLE_FIELD]: "x" })).toEqual([]);
	});
});

describe("chapterKind title, tags and properties (AC-6.4)", () => {
	it("AC-6.4 gensv1: chapter 1 is titled GenSV1C01 - <title> and tagged manabi/chapter/gensv1c01", () => {
		const v = { [PROP.bookCode]: "GenSV1", [PROP.chapterNo]: 1, [TITLE_FIELD]: "あいさつ" };
		expect(kind.filename(v)).toBe("GenSV1C01 - あいさつ");
		expect(kind.kindTags(v, "manabi")).toEqual(["manabi/chapter", "manabi/book/gensv1", "manabi/chapter/gensv1c01"]);
	});

	it("AC-6.4 msa1: chapter 3 → MSA1C03", () => {
		expect(kind.filename({ [PROP.bookCode]: "MSA1", [PROP.chapterNo]: "3", [TITLE_FIELD]: "Ryouri" })).toBe("MSA1C03 - Ryouri");
	});

	it("names nothing and tags only the kind while the number is invalid", () => {
		const v = { [PROP.bookCode]: "GenSV1", [PROP.chapterNo]: "x", [TITLE_FIELD]: "a" };
		expect(kind.filename(v)).toBe("");
		expect(kind.kindTags(v, "manabi")).toEqual(["manabi/chapter", "manabi/book/gensv1"]);
		expect(kind.kindTags({}, "manabi")).toEqual(["manabi/chapter"]);
	});

	it("AC-6.4 previews the final path in the book's folder", () => {
		const store = formOf(GENKI);
		store.set(TITLE_FIELD, "あいさつ");
		const field = fieldOf(kind, CHAPTER_PREVIEW_FIELD);
		expect(field.type === "readonly" ? field.compute(store.state(), settings) : "").toBe(`${BOOKS}/Genki/Vol 1/GenSV1C01 - あいさつ.md`);
		expect(field.modes).toEqual(["create"]);
	});

	it("previews only the folder until the name is complete", () => {
		const store = formOf(GENKI);
		const field = fieldOf(kind, CHAPTER_PREVIEW_FIELD);
		expect(field.type === "readonly" ? field.compute(store.state(), settings) : "").toBe(`${BOOKS}/Genki/Vol 1/`);
	});

	it("puts the chapter in its book's folder from the context", () => {
		const ix = tracedIndex();
		expect(kind.folder.sub?.({}, contextOf(book(ix, MSA1)), settings)).toBe("Marugoto/A1");
		expect(kind.folder.sub?.({}, null, settings)).toBe("");
	});

	it("writes the book link, the chapter code and the number as a number", () => {
		const ctx = bookContext();
		expect(kind.computed?.({ [PROP.bookCode]: "GenSV1", [PROP.chapterNo]: "1" }, ctx)).toEqual({
			[PROP.book]: "[[Genki Vol 1]]",
			[PROP.chapterCode]: "GenSV1C01",
			[PROP.chapterNo]: 1,
		});
		expect(kind.computed?.({ [PROP.bookCode]: "GenSV1", [PROP.chapterNo]: "x" }, null)).toEqual({});
	});
});

describe("chapterKind afterCreate (AC-6.4 next_chapter)", () => {
	const after = kind.hooks?.afterCreate;
	const ix = tracedIndex();

	it.each([
		["gensv1: create 1 → next 2", GENKI, 1, 2],
		["msa1: create 3 → next 4", MSA1, 3, 4],
		["mwa1: create 5 → next 6", MWA1, 5, 6],
		["mwa1: create 2 anyway → next 3", MWA1, "2", 3],
	])("AC-6.4 %s", (_name, seed, no, next) => {
		const patch = after?.(created(seed.code, no), contextOf(book(ix, seed)), ix);
		expect(patch).toEqual({ path: seed.path, set: { [PROP.nextChapter]: next }, skipIfHandsoff: true });
	});

	it("counts the new chapter once it is indexed", () => {
		const withNew = tracedIndex([chapterNote("GenSV1", 1, "GenSV1C01", "あいさつ")]);
		expect(after?.(created("GenSV1", 1), contextOf(book(withNew, GENKI)), withNew)?.set).toEqual({ [PROP.nextChapter]: 2 });
	});

	it("patches the context's book while it is not indexed", () => {
		const ctx = bookContext({ bookCode: "Fresh1" });
		expect(after?.(created("Fresh1", 0), ctx, ix)).toEqual({ path: ctx.path, set: { [PROP.nextChapter]: 1 }, skipIfHandsoff: true });
	});

	it("skips a handsoff book (index summary)", () => {
		const hands = tracedIndex([bookNote({ ...GENKI, path: "Books/H.md", code: "Hand1", handsoff: true })]);
		expect(after?.(created("Hand1", 1), contextOf(book(hands, { ...GENKI, code: "Hand1" })), hands)).toBeNull();
	});

	it("skips a handsoff book (context tags)", () => {
		expect(after?.(created("Fresh1", 1), bookContext({ bookCode: "Fresh1", tags: ["#handsoff"] }), ix)).toBeNull();
		expect(after?.(created("Fresh1", 1), bookContext({ bookCode: "Fresh1", tags: [HANDSOFF_TAG.toUpperCase()] }), ix)).toBeNull();
	});

	it("patches nothing without a book context or a valid number", () => {
		expect(after?.(created("GenSV1", 1), null, ix)).toBeNull();
		expect(after?.(created("GenSV1", "x"), contextOf(book(ix, GENKI)), ix)).toBeNull();
	});
});

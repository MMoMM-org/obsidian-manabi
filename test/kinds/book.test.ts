/** Book kind (PRD Feature 6: AC-6.1, AC-6.2, AC-6.3; SDD book row, Chapter numbering "Book code"). */

import { describe, expect, it } from "vitest";
import { createIndexStore } from "../../src/core/index/store";
import { PROP } from "../../src/core/schema";
import type { FieldDef } from "../../src/core/types";
import { BOOK_PREVIEW_FIELD, bookKind, bookSubFolder } from "../../src/kinds/book";
import { TITLE_FIELD } from "../../src/kinds/shared";
import { fieldOf, formFor, tracedIndex } from "./bookIndex";
import { settingsWith } from "./fixtures";

const settings = settingsWith();
const BOOKS = settings.folders.books;

function genki() {
	const store = formFor(bookKind(settings), settings);
	store.set(TITLE_FIELD, "Genki Vol 2");
	store.set(PROP.bookFamily, "Genki");
	store.set(PROP.bookLevel, "Vol 2");
	return store;
}

function suggestions(field: FieldDef, store = formFor(bookKind(settings), settings)): string[] {
	if (field.type !== "combobox") throw new Error(`${field.id} is not a combobox`);
	return field.suggest(store.state(), tracedIndex());
}

describe("bookKind fields", () => {
	it("AC-6.1 lists name, type, family, level, code and description in mockup order", () => {
		const kind = bookKind(settings);
		const shown = kind.fields.filter((f) => f.id !== PROP.nextChapter && f.id !== BOOK_PREVIEW_FIELD);
		expect(shown.map((f) => [f.id, f.label])).toEqual([
			[TITLE_FIELD, "Name"],
			[PROP.bookType, "Type"],
			[PROP.bookFamily, "Family"],
			[PROP.bookLevel, "Level"],
			[PROP.bookCode, "Book code"],
			[PROP.description, "Description"],
		]);
		expect(kind.fields.map((f) => f.id).slice(-2)).toEqual([PROP.nextChapter, BOOK_PREVIEW_FIELD]);
		expect(kind.fields.every((f) => f.group === "main")).toBe(true);
	});

	it("keeps the same field ids for any settings", () => {
		const ids = (s = settings) => bookKind(s).fields.map((f) => f.id);
		expect(ids(settingsWith({ languages: { english: false, native: "de" }, romaji: { enabled: false } }))).toEqual(ids());
	});

	it("is the book kind with its own book tag, in the books folder, without inherited context", () => {
		const kind = bookKind(settings);
		expect([kind.id, kind.label, kind.icon]).toEqual(["book", "Book", "book"]);
		expect(kind.context).toEqual({ inherit: false });
		expect(kind.folder.role).toBe("books");
		expect(kind.kindTags({ [PROP.bookCode]: "GenSV1" }, "manabi")).toEqual(["manabi/book", "manabi/book/gensv1"]);
		expect(kind.kindTags({}, "jp")).toEqual(["jp/book"]);
		expect(kind.filename({ [TITLE_FIELD]: "Genki Vol 1" })).toBe("Genki Vol 1");
		expect(kind.filename({})).toBe("");
		expect(kind.hooks).toBeUndefined();
	});

	it("checks duplicates by name and by book code", () => {
		const keys = bookKind(settings).duplicate({ [TITLE_FIELD]: "Genki Vol 1", [PROP.bookCode]: "GenSV1" });
		expect(keys).toEqual([
			{ space: "name", value: "Genki Vol 1", kinds: ["book"] },
			{ space: "bookCode", value: "GenSV1", kinds: ["book"] },
		]);
		expect(bookKind(settings).duplicate({})).toEqual([]);
	});

	it("writes book_name from the name and starts next_chapter at 1", () => {
		const kind = bookKind(settings);
		expect(kind.computed?.({ [TITLE_FIELD]: "Genki Vol 1" }, null)).toEqual({ [PROP.bookName]: "Genki Vol 1" });
		expect(kind.computed?.({}, null)).toEqual({});
		const store = formFor(kind, settings);
		expect(store.state().values[PROP.nextChapter]).toBe(1);
		expect(store.flags(PROP.nextChapter).visible).toBe(false);
		expect(fieldOf(kind, PROP.nextChapter).out?.property).toBe(PROP.nextChapter);
	});

	it.each([
		[PROP.bookType, PROP.bookType],
		[PROP.bookFamily, PROP.bookFamily],
		[PROP.bookLevel, PROP.bookLevel],
		[PROP.bookCode, PROP.bookCode],
	])("maps %s to its property", (id, property) => {
		expect(fieldOf(bookKind(settings), id).out).toEqual({ property, placeholder: property });
	});

	it("AC-2.4 requires a name and a book code", () => {
		const store = formFor(bookKind(settings), settings);
		expect(store.errors()[TITLE_FIELD]?.message).toBe("Name is required");
		expect(store.errors()[PROP.bookCode]?.code).toBe("required");
		expect(store.canSubmit()).toBe(false);
		expect(genki().canSubmit()).toBe(true);
	});
});

describe("bookKind type", () => {
	it("AC-6.1 offers Study / Work / Utility and defaults to Study", () => {
		const field = fieldOf(bookKind(settings), PROP.bookType);
		expect(field.type === "segmented" ? field.options : []).toEqual([
			{ value: "study", label: "Study" },
			{ value: "work", label: "Work" },
			{ value: "utility", label: "Utility" },
		]);
		const store = formFor(bookKind(settings), settings);
		expect(store.state().values[PROP.bookType]).toBe("study");
		expect(store.flags(PROP.bookType).required).toBe(true);
	});
});

describe("bookKind family and level", () => {
	it("AC-6.1 family suggests the existing families once, sorted, and accepts new text", () => {
		const field = fieldOf(bookKind(settings), PROP.bookFamily);
		expect(field.type === "combobox" && field.allowNew).toBe(true);
		expect(suggestions(field)).toEqual(["Genki", "Marugoto"]);
	});

	it("AC-6.1 level suggests the levels of the chosen family, all levels otherwise", () => {
		const field = fieldOf(bookKind(settings), PROP.bookLevel);
		expect(field.type === "combobox" && field.allowNew).toBe(true);
		expect(suggestions(field)).toEqual(["A1", "Vol 1"]);
		const store = formFor(bookKind(settings), settings);
		store.set(PROP.bookFamily, "marugoto");
		expect(suggestions(field, store)).toEqual(["A1"]);
		store.set(PROP.bookFamily, "Minna no Nihongo");
		expect(suggestions(field, store)).toEqual(["A1", "Vol 1"]);
	});

	it("suggests nothing from books without family or level values", () => {
		const bare = createIndexStore({ classify: () => "book", propWhitelist: [] });
		bare.upsert({ path: "B.md", mtime: 1, tags: [], frontmatter: { [PROP.bookFamily]: 3 } });
		const kind = bookKind(settings);
		const store = formFor(kind, settings, { index: bare });
		for (const id of [PROP.bookFamily, PROP.bookLevel]) {
			const f = fieldOf(kind, id);
			expect(f.type === "combobox" ? f.suggest(store.state(), bare) : null).toEqual([]);
		}
	});
});

describe("bookKind code", () => {
	it("AC-6.2 proposes a free code at once from family, type and level", () => {
		const store = formFor(bookKind(settings), settings);
		store.set(PROP.bookFamily, "Minna");
		store.set(PROP.bookLevel, "Shokyu 1");
		expect(store.state().values[PROP.bookCode]).toBe("MinSS1");
		expect(store.flags(PROP.bookCode).source).toBe("auto");
		store.set(PROP.bookType, "work");
		expect(store.state().values[PROP.bookCode]).toBe("MinWS1");
	});

	it("AC-6.2 never proposes a taken code: Genki/Study/Vol 1 → GenSV1A", () => {
		const store = formFor(bookKind(settings), settings);
		store.set(PROP.bookFamily, "Genki");
		store.set(PROP.bookLevel, "Vol 1");
		expect(store.state().values[PROP.bookCode]).toBe("GenSV1A");
		expect(store.errors()[PROP.bookCode]).toBeUndefined();
	});

	it("proposes nothing before family or level is entered", () => {
		const store = formFor(bookKind(settings), settings);
		expect(store.state().values[PROP.bookCode]).toBeUndefined();
		store.set(PROP.bookLevel, "N5");
		expect(store.state().values[PROP.bookCode]).toBe("BkSN5");
	});

	it("AC-6.2 a manually entered code that exists is an error at the field naming the book", () => {
		const store = genki();
		store.set(PROP.bookCode, "msa1");
		expect(store.errors()[PROP.bookCode]).toEqual({
			code: "duplicate",
			message: "The code msa1 is already used by “Marugoto A1 Katsudoo”. Choose another code.",
			severity: "error",
		});
		expect(store.canSubmit()).toBe(false);
	});

	it.each(["A", "GenSV1-2", "あいう", "ABCDEFGHIJKLMNOPQ"])("AC-6.2 rejects the malformed code %s", (code) => {
		const store = genki();
		store.set(PROP.bookCode, code);
		expect(store.errors()[PROP.bookCode]).toEqual({
			code: "pattern",
			message: "Use 2 to 16 letters or digits.",
			severity: "error",
		});
	});

	it("AC-6.2 never traps the user: a free manual code is accepted, a cleared code is proposed again", () => {
		const store = genki();
		store.set(PROP.bookCode, "MSA1");
		store.set(PROP.bookCode, "Gk2");
		expect(store.canSubmit()).toBe(true);
		expect(store.flags(PROP.bookCode).source).toBe("user");
		store.set(PROP.bookCode, "");
		store.set(PROP.bookLevel, "Vol 3");
		expect(store.state().values[PROP.bookCode]).toBe("GenSV3");
	});

	it("is entered at creation only", () => {
		expect(fieldOf(bookKind(settings), PROP.bookCode).modes).toEqual(["create"]);
	});
});

describe("bookKind preview and folder", () => {
	it("AC-6.3 previews title and folder from the book folder pattern", () => {
		const store = formFor(bookKind(settings), settings);
		store.set(TITLE_FIELD, "Genki Vol 1");
		store.set(PROP.bookFamily, "Genki");
		store.set(PROP.bookLevel, "Vol 1");
		const field = fieldOf(bookKind(settings), BOOK_PREVIEW_FIELD);
		const text = field.type === "readonly" ? field.compute(store.state(), settings) : "";
		expect(text).toBe(`Title Genki Vol 1 · Folder ${BOOKS}/Genki/Vol 1/`);
		expect(field.modes).toEqual(["create"]);
		expect(field.out).toBeUndefined();
	});

	it("AC-6.3 renders the folder from the configured pattern", () => {
		const custom = settingsWith({ bookFolderPattern: "{type}/{family} {code}", folders: { ...settings.folders, books: "B" } });
		const kind = bookKind(custom);
		const values = { [PROP.bookFamily]: "Genki", [PROP.bookType]: "work", [PROP.bookCode]: "GenWV1" };
		expect(kind.folder.sub?.(values, null, custom)).toBe("Work/Genki GenWV1");
		const field = fieldOf(kind, BOOK_PREVIEW_FIELD);
		const state = formFor(kind, custom, { values }).state();
		expect(field.type === "readonly" ? field.compute(state, custom) : "").toBe("Title  · Folder B/Work/Genki GenWV1/");
	});

	it("falls back to the books folder itself when the pattern cannot be rendered", () => {
		const kind = bookKind(settings);
		expect(kind.folder.sub?.({}, null, settings)).toBe("");
		expect(kind.folder.sub?.({ [PROP.bookFamily]: "Genki" }, null, settings)).toBe("");
		const field = fieldOf(kind, BOOK_PREVIEW_FIELD);
		const state = formFor(kind, settings, { values: { [TITLE_FIELD]: "X" } }).state();
		expect(field.type === "readonly" ? field.compute(state, settings) : "").toBe(`Title X · Folder ${BOOKS}/`);
	});

	it("bookSubFolder renders family, level, type, code and name from note properties", () => {
		const s = settingsWith({ bookFolderPattern: "{name}/{level}" });
		expect(bookSubFolder({ [PROP.bookName]: "Genki", [PROP.bookLevel]: "Vol 1" }, s)).toBe("Genki/Vol 1");
		expect(bookSubFolder({ [PROP.bookName]: 3, [PROP.bookLevel]: "Vol 1" }, s)).toBe("");
		expect(bookSubFolder({ [PROP.bookType]: "utility" }, settingsWith({ bookFolderPattern: "{type}" }))).toBe("Utility");
		expect(bookSubFolder({ [PROP.bookType]: "odd" }, settingsWith({ bookFolderPattern: "{type}" }))).toBe("odd");
	});
});

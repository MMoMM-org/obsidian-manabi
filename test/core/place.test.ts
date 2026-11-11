/**
 * Where a note belongs and its neighbours, for the side panel (SDD AC-14.4;
 * mockups/index.html: Side panel). Runs on the real index store.
 */

import { describe, expect, it } from "vitest";
import { createIndexStore, type ClassifyNote, type NoteInput } from "../../src/core/index/store";
import { chapterMembers, chapterNeighbours, memberNeighbours, placeOf, relatedCollections, relatedKanji } from "../../src/core/place";
import type { IndexReader, KindId, NoteSummary } from "../../src/core/types";

const R = "manabi";
const WHITELIST = ["book_code", "chapter_code", "chapter_no", "collection_code", "kanji_form"];
const KINDS = ["kanji", "grammar", "collection", "note", "book", "chapter", "exercise"];

const classify: ClassifyNote = ({ tags }) => {
	for (const tag of tags) {
		const [root, kind, sub] = tag.split("/");
		if (root !== R || kind === undefined) continue;
		if (kind === "vocab" && sub !== undefined) return "vocab";
		if (sub === undefined && KINDS.includes(kind)) return kind as KindId;
	}
	return null;
};

function input(path: string, tags: string[], frontmatter: Record<string, unknown> = {}): NoteInput {
	return { path, mtime: 1, tags, frontmatter };
}

const book = (code: string): NoteInput => input(`Books/${code}.md`, [`${R}/book`, `${R}/book/${code.toLowerCase()}`], { book_code: code });

function chapter(bookCode: string, n: number): NoteInput {
	const code = `${bookCode}C${String(n).padStart(2, "0")}`;
	return input(`Books/${code}.md`, [`${R}/chapter`, `${R}/book/${bookCode.toLowerCase()}`, `${R}/chapter/${code.toLowerCase()}`], {
		book_code: bookCode,
		chapter_code: code,
		chapter_no: n,
	});
}

const vocab = (title: string, tags: string[] = [], fm: Record<string, unknown> = {}): NoteInput => input(`Vocab/${title}.md`, [`${R}/vocab/noun`, ...tags], fm);
const kind = (k: string, title: string, tags: string[] = [], fm: Record<string, unknown> = {}): NoteInput => input(`${k}/${title}.md`, [`${R}/${k}`, ...tags], fm);
const ch = (code: string): string => `${R}/chapter/${code.toLowerCase()}`;

function indexOf(notes: NoteInput[]): IndexReader {
	const store = createIndexStore({ classify, propWhitelist: WHITELIST });
	for (const n of notes) store.upsert(n);
	store.markReady();
	return store;
}

function at(index: IndexReader, path: string): NoteSummary {
	const n = index.get(path);
	if (n === undefined) throw new Error(`not indexed: ${path}`);
	return n;
}

const titles = (list: readonly NoteSummary[]): string[] => list.map((n) => n.title);
const titleOf = (n: NoteSummary | null): string | null => n?.title ?? null;

describe("placeOf", () => {
	it("a chapter belongs to its book", () => {
		const index = indexOf([book("Gen"), chapter("Gen", 1)]);
		const place = placeOf(index, at(index, "Books/GenC01.md"), R);
		expect([titleOf(place.book), titleOf(place.chapter)]).toEqual(["Gen", null]);
	});

	it("a study note belongs to the chapter of its first chapter tag and that chapter's book", () => {
		const index = indexOf([book("Gen"), chapter("Gen", 1), chapter("Gen", 2), vocab("食べる", [ch("GenC01"), ch("GenC02")])]);
		const place = placeOf(index, at(index, "Vocab/食べる.md"), R);
		expect([titleOf(place.book), titleOf(place.chapter)]).toEqual(["Gen", "GenC01"]);
	});

	it("a note without a chapter tag belongs to the book of its book tag", () => {
		const index = indexOf([book("Gen"), kind("collection", "Greetings", [`${R}/book/gen`])]);
		const place = placeOf(index, at(index, "collection/Greetings.md"), R);
		expect([titleOf(place.book), titleOf(place.chapter)]).toEqual(["Gen", null]);
	});

	it("a bare chapter tag (no code) is no chapter, so the note falls back to its book tag", () => {
		const index = indexOf([book("Gen"), chapter("Gen", 1), vocab("食べる", [`${R}/chapter/`, `${R}/book/gen`])]);
		const place = placeOf(index, at(index, "Vocab/食べる.md"), R);
		expect([titleOf(place.book), titleOf(place.chapter)]).toEqual(["Gen", null]);
	});

	it("stops at what exists: a missing chapter or book is null", () => {
		const index = indexOf([chapter("Gen", 1), vocab("a", [ch("GenC09")]), vocab("b", [ch("GenC01")])]);
		expect(placeOf(index, at(index, "Vocab/a.md"), R)).toEqual({ book: null, chapter: null });
		expect(titleOf(placeOf(index, at(index, "Vocab/b.md"), R).chapter)).toBe("GenC01");
		expect(placeOf(index, at(index, "Vocab/b.md"), R).book).toBeNull();
	});

	it("a book and an untagged note have no place", () => {
		const index = indexOf([book("Gen"), vocab("a")]);
		expect(placeOf(index, at(index, "Books/Gen.md"), R)).toEqual({ book: null, chapter: null });
		expect(placeOf(index, at(index, "Vocab/a.md"), R)).toEqual({ book: null, chapter: null });
	});
});

describe("chapterNeighbours", () => {
	it("previous and next chapter by chapter_no", () => {
		const index = indexOf([book("Gen"), chapter("Gen", 3), chapter("Gen", 1), chapter("Gen", 2), chapter("Oth", 4)]);
		const n = chapterNeighbours(index, at(index, "Books/GenC02.md"));
		expect([titleOf(n.previous), titleOf(n.next)]).toEqual(["GenC01", "GenC03"]);
	});

	it("the first chapter has no previous, the last no next", () => {
		const index = indexOf([chapter("Gen", 0), chapter("Gen", 1)]);
		expect(chapterNeighbours(index, at(index, "Books/GenC00.md")).previous).toBeNull();
		expect(chapterNeighbours(index, at(index, "Books/GenC01.md"))).toEqual({ previous: at(index, "Books/GenC00.md"), next: null });
	});

	it("a chapter without a book code has no neighbours", () => {
		const index = indexOf([input("Books/x.md", [`${R}/chapter`], { chapter_no: 1 })]);
		expect(chapterNeighbours(index, at(index, "Books/x.md"))).toEqual({ previous: null, next: null });
	});
});

describe("chapterMembers and memberNeighbours", () => {
	const notes = (): NoteInput[] => [
		chapter("Gen", 1),
		kind("grammar", "〜です", [ch("GenC01")]),
		vocab("食べる", [ch("GenC01")]),
		vocab("こんにちは", [ch("GenC01")]),
		vocab("さようなら", [ch("GenC01")]),
		vocab("other", [ch("GenC02")]),
		input("Notes/plain.md", [ch("GenC01")]),
	];

	it("lists the chapter's study notes by kind group, then title", () => {
		const index = indexOf(notes());
		expect(titles(chapterMembers(index, at(index, "Books/GenC01.md"), R))).toEqual(["こんにちは", "さようなら", "食べる", "〜です"]);
	});

	it("a chapter without a code has no members", () => {
		const index = indexOf([input("Books/x.md", [`${R}/chapter`]), ...notes().slice(1)]);
		expect(chapterMembers(index, at(index, "Books/x.md"), R)).toEqual([]);
	});

	it("neighbours follow that order inside the chapter", () => {
		const index = indexOf(notes());
		const chap = at(index, "Books/GenC01.md");
		const n = memberNeighbours(index, at(index, "Vocab/食べる.md"), chap, R);
		expect([titleOf(n.previous), titleOf(n.next)]).toEqual(["さようなら", "〜です"]);
		expect(memberNeighbours(index, at(index, "Vocab/こんにちは.md"), chap, R).previous).toBeNull();
		expect(memberNeighbours(index, at(index, "grammar/〜です.md"), chap, R).next).toBeNull();
	});

	it("a note outside the chapter has no neighbours", () => {
		const index = indexOf(notes());
		expect(memberNeighbours(index, at(index, "Vocab/other.md"), at(index, "Books/GenC01.md"), R)).toEqual({ previous: null, next: null });
	});
});

describe("related notes", () => {
	it("related kanji: kanji notes whose character occurs in the title or kanji_form, in order", () => {
		const index = indexOf([
			vocab("たべもの", [], { kanji_form: "食べ物" }),
			kind("kanji", "物"),
			kind("kanji", "食"),
			kind("kanji", "飲"),
			vocab("物", []),
		]);
		expect(titles(relatedKanji(index, at(index, "Vocab/たべもの.md")))).toEqual(["食", "物"]);
	});

	it("a kanji note is not related to itself", () => {
		const index = indexOf([kind("kanji", "食")]);
		expect(relatedKanji(index, at(index, "kanji/食.md"))).toEqual([]);
	});

	it("related collections: collection notes whose tag the note carries", () => {
		const coll = (code: string): NoteInput => kind("collection", code, [`${R}/collection/${code}`], { collection_code: code });
		const index = indexOf([
			coll("greetings"),
			coll("food"),
			coll("time"),
			kind("collection", "sub", [`${R}/collection/sub`, `${R}/collection/greetings`], { collection_code: "sub" }),
			vocab("こんにちは", [`${R}/collection/greetings`, `${R}/collection/food`]),
			vocab("note tagged with a vocab", [`${R}/collection/x`]),
			vocab("x", [`${R}/collection/x`]),
		]);
		expect(titles(relatedCollections(index, at(index, "Vocab/こんにちは.md"), R))).toEqual(["food", "greetings"]);
		expect(relatedCollections(index, at(index, "collection/greetings.md"), R)).toEqual([]);
		expect(relatedCollections(index, at(index, "Vocab/x.md"), R)).toEqual([]);
	});
});

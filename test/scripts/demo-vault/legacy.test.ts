/** Old vault schema → Manabi values (scripts/demo-vault/legacy.ts), on synthetic notes. */

import { describe, expect, it } from "vitest";
import { bodyTag, demoSet, frontmatterTags, mapNote, targetKind, type OldNote } from "../../../scripts/demo-vault/legacy";
import { Counter } from "../../../scripts/demo-vault/report";

function note(title: string, fm: Record<string, unknown>, path = `X/${title}.md`): OldNote {
	return { path, title, fm: { Created: "2025-01-02", ...fm }, body: "" };
}

const BOOK = note("Sample Course A1", {
	tags: ["gakushuu/book/sample/scsa1", "kinko/demo"],
	BookType: "Study",
	BookLevel: "A1",
	BookName: "Sample Course",
	BookFamily: "Sample",
	BookCode: "ScSA1",
	NextBookChapter: "2",
	description: "A course",
	banner: "[[cover.jpg]]",
});
const CHAPTER = note("ScSA1C01 - Start", {
	tags: ["gakushuu/book/sample/scsa1", "gakushuu/chapter/sample/scsa1c01", "kinko/demo"],
	Book: "[[Sample Course A1]]",
	BookCode: "ScSA1",
	BookChapter: "C01",
	ChapterCode: "ScSA1C01",
	description: "First steps",
	aliases: ["Start"],
});
const COLLECTION = note("Colours", { tags: ["goishuu/colours", "nihongo/collection", "kinko/demo"], CollectionCode: "Colours", description: "Colour words" });
const VERB = note("たべる", {
	tags: ["linker-include", "ankikaado", "kinko/demo", "nihongo/vocab/verb", "goishuu/colours", "goishuu/elsewhere"],
	NihongoDictionary: "たべる",
	NihongoRomaji: "taberu",
	NihongoKanji: ["食べる"],
	NihongoMasu: "たべます",
	NihongoTe: "",
	NihongoVerbType: "Ichidan",
	TranslationEnglish: "to eat",
	TranslationNative: "essen",
	aliases: ["食べる", "たべます", "eat"],
	description: "essen",
	VaultVersion: 0.2,
	obsidianUIMode: "source",
	th: null,
});
const ALL = [BOOK, CHAPTER, COLLECTION, VERB];

describe("targetKind", () => {
	it("reads the kind from the old tags and the chapter properties", () => {
		expect(ALL.map(targetKind)).toEqual(["book", "chapter", "collection", "vocab"]);
		expect(targetKind(note("G", { tags: ["nihongo/grammar"] }))).toBe("grammar");
		expect(targetKind(note("N", { tags: ["manabi", "manabi/grammar"] }))).toBe("note");
		expect(targetKind(note("Doc", { tags: ["kinko/documentation"] }))).toBe("plain");
	});
});

describe("frontmatterTags", () => {
	it("turns context tags into Manabi tags, drops the old kind tags and keeps foreign ones", () => {
		const counts = new Counter();
		const tags = frontmatterTags(["gakushuu/chapter/sample/scsa1c01", "nihongo/vocab/noun", "kinko/demo", "goishuu/colours", "goishuu/gone", "own/tag"], demoSet(ALL), counts);
		expect(tags).toEqual(["manabi/book/scsa1", "manabi/chapter/scsa1c01", "manabi/collection/colours", "own/tag"]);
		expect(counts.get("tag-removed")).toBe(1);
	});
});

describe("bodyTag", () => {
	it("maps old inline tags, drops unknown collections and keeps other tags", () => {
		const demo = demoSet(ALL);
		expect(bodyTag("goishuu/colours", demo)).toBe("manabi/collection/colours");
		expect(bodyTag("goishuu/gone", demo)).toBeNull();
		expect(bodyTag("gakushuu/chapter/sample/scsa1c01", demo)).toBe("manabi/chapter/scsa1c01");
		expect(bodyTag("ankikaado", demo)).toBe("ankikaado");
	});
});

describe("mapNote", () => {
	it("maps a vocab note to the vocab form's values", () => {
		const counts = new Counter();
		const mapped = mapNote(VERB, "vocab", demoSet(ALL), counts);
		expect(mapped).toEqual({
			kind: "vocab",
			created: "2025-01-02",
			context: null,
			values: {
				title: "たべる",
				type: "verb",
				reading: "たべる",
				kanji_form: ["食べる"],
				romaji: "taberu",
				meaning_en: "to eat",
				meaning_native: "essen",
				verb_class: "ichidan",
				forms_masu: "たべます",
				description: "essen",
				add_flashcard: true,
			},
			aliases: ["食べる", "たべます", "eat"],
			tags: ["manabi/collection/colours"],
		});
		expect(counts.lines()).toContain("property-dropped: th (no mapping) 1");
		expect(counts.lines()).toContain("property-dropped: VaultVersion 1");
	});

	it("turns links in kanji spellings and aliases into their text", () => {
		const linked = { ...VERB, fm: { ...VERB.fm, NihongoKanji: ["[[食べる]]"], aliases: ["[[食べる]]", "[[喰べる|喰]]"] } };
		const counts = new Counter();
		const mapped = mapNote(linked, "vocab", demoSet(ALL), counts);
		expect(mapped.values["kanji_form"]).toEqual(["食べる"]);
		expect(mapped.aliases).toEqual(["食べる", "喰"]);
		expect(counts.get("link-to-text")).toBe(3);
	});

	it("maps a book, its name taken from the title", () => {
		const mapped = mapNote(BOOK, "book", demoSet(ALL), new Counter());
		expect(mapped.values).toEqual({
			title: "Sample Course A1",
			book_type: "study",
			book_family: "Sample",
			book_level: "A1",
			book_code: "ScSA1",
			next_chapter: 2,
			description: "A course",
		});
	});

	it("maps a chapter with its book as the context", () => {
		const mapped = mapNote(CHAPTER, "chapter", demoSet(ALL), new Counter());
		expect(mapped.values).toEqual({ title: "Start", book_code: "ScSA1", chapter_no: 1, description: "First steps" });
		expect(mapped.context).toMatchObject({ kind: "book", bookCode: "ScSA1", title: "Sample Course A1" });
		expect(mapped.aliases).toEqual(["Start"]);
	});

	it("maps a chapter whose book is not in the demo set without a context", () => {
		expect(mapNote(CHAPTER, "chapter", demoSet([CHAPTER]), new Counter()).context).toBeNull();
	});

	it("lowercases a collection code for Manabi's code pattern", () => {
		expect(mapNote(COLLECTION, "collection", demoSet(ALL), new Counter()).values).toEqual({ title: "Colours", collection_code: "colours", description: "Colour words" });
	});

	it("maps an own note's old sub-tag to the personal tag", () => {
		const own = note("Verbs", { tags: ["manabi", "manabi/grammar"], description: "About verbs" });
		expect(mapNote(own, "note", demoSet([own]), new Counter()).values).toEqual({ title: "Verbs", subtag: "grammar", description: "About verbs" });
	});

	it("rejects a chapter whose code does not match its book and number", () => {
		const wrong = note("ScSA1C01 - Start", { ...CHAPTER.fm, ChapterCode: "ScSA1C09" });
		expect(() => mapNote(wrong, "chapter", demoSet(ALL), new Counter())).toThrow(/ScSA1C09/);
	});

	it("rejects a note without a creation date", () => {
		const undated = { ...VERB, fm: { ...VERB.fm, Created: undefined } };
		expect(() => mapNote(undated, "vocab", demoSet(ALL), new Counter())).toThrow(/Created/);
	});
});

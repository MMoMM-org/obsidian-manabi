/** Tag root, tag builders, property names and slugs (SDD Data Storage Changes, ADR-11). */

import { describe, expect, it } from "vitest";
import {
	ADJECTIVE_CLASSES,
	BOOK_TYPES,
	DEFAULT_TAG_ROOT,
	HANDSOFF_TAG,
	isHandsoffTag,
	hasHandsoffTag,
	frontmatterTags,
	JLPT_LEVELS,
	KIND_IDS,
	LINKER_INCLUDE_TAG,
	PROP,
	RESERVED_NOTE_SUBTAGS,
	VERB_CLASSES,
	VOCAB_TYPES,
	bookTag,
	chapterTag,
	collectionTag,
	kindTag,
	noteTag,
	slug,
	tagCode,
	validateTagRoot,
	vocabTag,
} from "../../src/core/schema";

describe("schema constants", () => {
	it("defaults the tag root to manabi", () => {
		expect(DEFAULT_TAG_ROOT).toBe("manabi");
	});

	it("names the other written tags", () => {
		expect(LINKER_INCLUDE_TAG).toBe("linker-include");
		expect(HANDSOFF_TAG).toBe("handsoff");
	});

	it.each([
		[KIND_IDS, ["vocab", "kanji", "grammar", "collection", "note", "book", "chapter", "exercise"]],
		[VOCAB_TYPES, ["verb", "noun", "adjective", "adverb", "other"]],
		[VERB_CLASSES, ["godan", "ichidan", "irregular"]],
		[ADJECTIVE_CLASSES, ["i", "na"]],
		[BOOK_TYPES, ["study", "work", "utility"]],
		[JLPT_LEVELS, ["N5", "N4", "N3", "N2", "N1"]],
		[RESERVED_NOTE_SUBTAGS, ["exercise"]],
	])("enumerates %j", (actual, expected) => {
		expect(actual).toEqual(expected);
	});

	it.each([
		["reading", "reading"],
		["kanjiForm", "kanji_form"],
		["romaji", "romaji"],
		["meaningEn", "meaning_en"],
		["meaningNative", "meaning_native"],
		["description", "description"],
		["verbClass", "verb_class"],
		["adjectiveClass", "adjective_class"],
		["formsMasu", "forms_masu"],
		["formsTe", "forms_te"],
		["formsTa", "forms_ta"],
		["formsNai", "forms_nai"],
		["formsBa", "forms_ba"],
		["formsVolitional", "forms_volitional"],
		["formsAdjPresAffPlain", "forms_adj_pres_aff_plain"],
		["formsAdjPresAffPolite", "forms_adj_pres_aff_polite"],
		["formsAdjPresNegPlain", "forms_adj_pres_neg_plain"],
		["formsAdjPresNegPolite", "forms_adj_pres_neg_polite"],
		["formsAdjPastAffPlain", "forms_adj_past_aff_plain"],
		["formsAdjPastAffPolite", "forms_adj_past_aff_polite"],
		["formsAdjPastNegPlain", "forms_adj_past_neg_plain"],
		["formsAdjPastNegPolite", "forms_adj_past_neg_polite"],
		["formsAdjAdverb", "forms_adj_adverb"],
		["aliases", "aliases"],
		["created", "created"],
		["tags", "tags"],
		["onReadings", "on_readings"],
		["kunReadings", "kun_readings"],
		["strokes", "strokes"],
		["jlpt", "jlpt"],
		["pattern", "pattern"],
		["collectionCode", "collection_code"],
		["bookCode", "book_code"],
		["bookName", "book_name"],
		["bookFamily", "book_family"],
		["bookType", "book_type"],
		["bookLevel", "book_level"],
		["nextChapter", "next_chapter"],
		["book", "book"],
		["chapter", "chapter"],
		["chapterNo", "chapter_no"],
		["chapterCode", "chapter_code"],
	] as const)("PROP.%s = %s", (key, name) => {
		expect(PROP[key]).toBe(name);
	});

	it("has no property names beyond the SDD schema", () => {
		expect(Object.keys(PROP)).toHaveLength(42);
	});
});

describe("tag builders", () => {
	it.each([
		["default root", DEFAULT_TAG_ROOT, "kanji", "manabi/kanji"],
		["custom root", "nihongo", "kanji", "nihongo/kanji"],
		["grammar", "jp", "grammar", "jp/grammar"],
		["collection", "jp", "collection", "jp/collection"],
		["book", "jp", "book", "jp/book"],
		["chapter", "jp", "chapter", "jp/chapter"],
		["exercise", "jp", "exercise", "jp/exercise"],
		["note", "jp", "note", "jp/note"],
	] as const)("kindTag: %s", (_name, root, kind, expected) => {
		expect(kindTag(root, kind)).toBe(expected);
	});

	it.each([
		["verb", "jp/vocab/verb"],
		["noun", "jp/vocab/noun"],
		["other", "jp/vocab/other"],
	] as const)("vocabTag %s", (type, expected) => {
		expect(vocabTag("jp", type)).toBe(expected);
	});

	it.each([
		["bookTag", bookTag, "GenSV1", "jp/book/gensv1"],
		["chapterTag", chapterTag, "GenSV1C03", "jp/chapter/gensv1c03"],
		["collectionTag", collectionTag, "food-words", "jp/collection/food-words"],
	])("%s lowercases the code", (_name, build, code, expected) => {
		expect(build("jp", code)).toBe(expected);
	});

	it.each([
		["no sub-tag", undefined, "jp/note"],
		["plain sub-tag", "verbs", "jp/note/verbs"],
		["sub-tag is slugged", "My Notes", "jp/note/my-notes"],
		["japanese sub-tag", "文法 メモ", "jp/note/文法-メモ"],
	])("noteTag: %s", (_name, sub, expected) => {
		expect(noteTag("jp", sub)).toBe(expected);
	});
});

describe("tagCode", () => {
	it.each([
		["the code of the first matching tag", ["jp/vocab/noun", "jp/chapter/gensv1c03", "jp/chapter/gensv1c04"], "gensv1c03"],
		["matched and returned as a tag key (case, leading #)", ["#JP/Chapter/GenSV1C03"], "gensv1c03"],
		["a bare prefix has no code and is skipped", ["jp/chapter/", "jp/chapter/gensv1c04"], "gensv1c04"],
		["another root or segment", ["other/chapter/x", "jp/book/x", "jp/chapters/x"], null],
		["no tags", [], null],
	])("%s", (_name, tags, expected) => {
		expect(tagCode(tags, "jp", "chapter")).toBe(expected);
	});
});

describe("validateTagRoot", () => {
	it.each([["manabi"], ["nihongo"], ["日本語"], ["jp-study"], ["jp_study"]])("accepts %j", (root) => {
		expect(validateTagRoot(root)).toEqual({ ok: true, value: root });
	});

	it("returns NFC", () => {
		expect(validateTagRoot("が")).toEqual({ ok: true, value: "が" });
	});

	it.each([
		["", "empty"],
		["my root", "whitespace"],
		[" manabi", "whitespace"],
		["manabi\t", "whitespace"],
		["#manabi", "hash"],
		["man#abi", "hash"],
		["manabi/vocab", "slash"],
		["/manabi", "slash"],
	])("rejects %j as %s", (root, reason) => {
		expect(validateTagRoot(root)).toEqual({ ok: false, reason });
	});
});

describe("slug", () => {
	it.each([
		["lowercases", "Verbs", "verbs"],
		["whitespace to dash", "my notes", "my-notes"],
		["whitespace run to one dash", "my \t notes", "my-notes"],
		["trims outer whitespace", "  notes  ", "notes"],
		["NFC", "が", "が"],
		["keeps japanese", "文法 メモ", "文法-メモ"],
		["keeps dash and underscore", "a-b_c", "a-b_c"],
		["removes hash", "a#b", "ab"],
		["removes slash", "a/b", "ab"],
		["removes backslash", "a\\b", "ab"],
		["removes colon", "a:b", "ab"],
		["removes asterisk", "a*b", "ab"],
		["removes question mark", "a?b", "ab"],
		["removes double quote", 'a"b', "ab"],
		["removes less than", "a<b", "ab"],
		["removes greater than", "a>b", "ab"],
		["removes pipe", "a|b", "ab"],
		["removes caret", "a^b", "ab"],
		["removes brackets", "[a]", "a"],
		["removal does not join words", "a # b", "a-b"],
		["empty stays empty", "", ""],
	])("%s", (_name, input, expected) => {
		expect(slug(input)).toBe(expected);
	});
});

describe("isHandsoffTag", () => {
	it.each([
		["handsoff", true],
		["#handsoff", true],
		[" HandsOff ", true],
		["handsoff/x", false],
		["hands", false],
	])("%s → %s", (tag, hit) => {
		expect(isHandsoffTag(tag)).toBe(hit);
	});
});

describe("hasHandsoffTag", () => {
	it.each([
		[["manabi/vocab/verb", "HandsOff"], true],
		["#handsoff", true],
		[["handsoff/x", 3, null], false],
		[undefined, false],
		[{ handsoff: true }, false],
	])("frontmatter tags %j → %s", (tags, hit) => {
		expect(hasHandsoffTag(tags)).toBe(hit);
	});
});

describe("frontmatterTags", () => {
	it.each([
		[["manabi/vocab/verb", 3, "mine"], ["manabi/vocab/verb", "mine"]],
		["manabi/grammar, fukushuu  mine", ["manabi/grammar", "fukushuu", "mine"]],
		[undefined, []],
		[{ tags: "x" }, []],
	])("frontmatter tags %j → %j", (raw, list) => {
		expect(frontmatterTags(raw)).toEqual(list);
	});
});

/** Review tag rule (spec 002 SDD Application Data Models, Implementation Examples). */

import { describe, expect, it } from "vitest";
import { REVIEW_KINDS, reviewTags, reviewTagsIn, validateReviewTag } from "../../src/core/review";
import type { KindId } from "../../src/core/types";

const ROOT = "fukushuu";
const TAG_ROOT = "manabi";

describe("reviewTags", () => {
	it("lists vocab, kanji, grammar and note as review kinds", () => {
		expect(REVIEW_KINDS).toEqual(["vocab", "kanji", "grammar", "note"]);
	});

	it("RV-1.1 maps the vocab kind tag and its chapter tag (walkthrough)", () => {
		const tags = ["manabi/vocab/noun", "linker-include", "ankikaado", "manabi/book/msa1", "manabi/chapter/msa1c01"];
		expect(reviewTags(tags, "vocab", ROOT, TAG_ROOT)).toEqual(["fukushuu/vocab/noun", "fukushuu/chapter/msa1c01"]);
	});

	it("RV-1.1 maps the full kind tag path for kanji, grammar and note without sub", () => {
		expect(reviewTags(["manabi/kanji"], "kanji", ROOT, TAG_ROOT)).toEqual(["fukushuu/kanji"]);
		expect(reviewTags(["manabi/grammar"], "grammar", ROOT, TAG_ROOT)).toEqual(["fukushuu/grammar"]);
		expect(reviewTags(["manabi/note"], "note", ROOT, TAG_ROOT)).toEqual(["fukushuu/note"]);
	});

	it("RV-1.1 keeps the sub path of a note tag under a nested root (walkthrough)", () => {
		const tags = ["manabi/note/tips", "manabi/chapter/msa1c01", "manabi/chapter/msa1c02"];
		expect(reviewTags(tags, "note", "study/review", TAG_ROOT)).toEqual([
			"study/review/note/tips",
			"study/review/chapter/msa1c01",
			"study/review/chapter/msa1c02",
		]);
	});

	it("RV-1.1 uses the first kind tag only", () => {
		expect(reviewTags(["manabi/vocab/noun", "manabi/vocab/verb"], "vocab", ROOT, TAG_ROOT)).toEqual(["fukushuu/vocab/noun"]);
	});

	it("RV-1.6 adds one chapter tag per chapter and ignores book tags", () => {
		const tags = ["manabi/kanji", "manabi/book/msa1", "manabi/chapter/msa1c01", "manabi/book/msa2", "manabi/chapter/msa2c03"];
		expect(reviewTags(tags, "kanji", ROOT, TAG_ROOT)).toEqual(["fukushuu/kanji", "fukushuu/chapter/msa1c01", "fukushuu/chapter/msa2c03"]);
	});

	it("RV-1.6 adds no chapter tag when the note has no chapters", () => {
		expect(reviewTags(["manabi/grammar", "manabi/book/msa1"], "grammar", ROOT, TAG_ROOT)).toEqual(["fukushuu/grammar"]);
	});

	it("RV-1.6 ignores a chapter tag without a code", () => {
		expect(reviewTags(["manabi/kanji", "manabi/chapter", "manabi/chapter/"], "kanji", ROOT, TAG_ROOT)).toEqual(["fukushuu/kanji"]);
	});

	it.each<KindId>(["collection", "book", "chapter", "exercise"])("RV-1.3 returns [] for %s", (kind) => {
		const tags = [`manabi/${kind}/x`, "manabi/chapter/msa1c01", "manabi/book/msa1"];
		expect(reviewTags(tags, kind, ROOT, TAG_ROOT)).toEqual([]);
	});

	it("RV-1.3 returns [] for a chapter note (walkthrough)", () => {
		expect(reviewTags(["manabi/chapter/msa1c01", "manabi/book/msa1"], "chapter", ROOT, TAG_ROOT)).toEqual([]);
	});

	it("RV-1.4 produces no review tag that starts with the tag root", () => {
		const tags = ["manabi/vocab/noun", "manabi/chapter/msa1c01", "manabi/chapter/msa1c02", "manabi/book/msa1", "other"];
		const result = reviewTags(tags, "vocab", ROOT, TAG_ROOT);
		expect(result.length).toBeGreaterThan(0);
		for (const tag of result) expect(tag.startsWith(`${TAG_ROOT}/`)).toBe(false);
	});

	it("deduplicates by tag key, keeping the first spelling", () => {
		const tags = ["manabi/note/tips", "manabi/chapter/MSA1C01", "#manabi/chapter/msa1c01", " manabi/chapter/msa1c01 "];
		expect(reviewTags(tags, "note", ROOT, TAG_ROOT)).toEqual(["fukushuu/note/tips", "fukushuu/chapter/MSA1C01"]);
	});

	it("matches kind and chapter tags by tag key (hash, case, NFC)", () => {
		const tags = ["#Manabi/Vocab/noun", "MANABI/chapter/msa1c01"];
		expect(reviewTags(tags, "vocab", ROOT, TAG_ROOT)).toEqual(["fukushuu/Vocab/noun", "fukushuu/chapter/msa1c01"]);
	});

	it("RV-1.1 cuts the tag root by path segments under a nested, differently written tag root", () => {
		const tags = ["Study/MANABI/vocab/noun", "study/manabi/chapter/msa1c01"];
		expect(reviewTags(tags, "vocab", ROOT, "#study/manabi")).toEqual(["fukushuu/vocab/noun", "fukushuu/chapter/msa1c01"]);
	});

	it("needs a segment boundary after the kind (manabi/vocabx is not vocab)", () => {
		expect(reviewTags(["manabi/vocabx", "manabi/vocab/noun"], "vocab", ROOT, TAG_ROOT)).toEqual(["fukushuu/vocab/noun"]);
		expect(reviewTags(["manabi/notes/tips"], "note", ROOT, TAG_ROOT)).toEqual([]);
		expect(reviewTags(["manabi/chapterx/msa1c01", "manabi/kanji"], "kanji", ROOT, TAG_ROOT)).toEqual(["fukushuu/kanji"]);
	});

	it("emits chapter tags even when the kind tag is missing", () => {
		expect(reviewTags(["manabi/chapter/msa1c01"], "vocab", ROOT, TAG_ROOT)).toEqual(["fukushuu/chapter/msa1c01"]);
	});
});

describe("reviewTagsIn", () => {
	it("finds the root and its sub-tags only", () => {
		const tags = ["fukushuu", "fukushuu/vocab/noun", "fukushuuX", "fukushuux/a", "manabi/vocab/noun", "other/fukushuu"];
		expect(reviewTagsIn(tags, ROOT)).toEqual(["fukushuu", "fukushuu/vocab/noun"]);
	});

	it("compares by tag key (hash, case)", () => {
		expect(reviewTagsIn(["#Fukushuu/chapter/msa1c01", "#FUKUSHUU"], ROOT)).toEqual(["#Fukushuu/chapter/msa1c01", "#FUKUSHUU"]);
	});

	it("handles a nested root", () => {
		expect(reviewTagsIn(["study/review/note", "study/reviewx", "study"], "study/review")).toEqual(["study/review/note"]);
	});
});

describe("validateReviewTag", () => {
	it("RV-2.4 rejects an empty value", () => {
		expect(validateReviewTag("", TAG_ROOT)).toEqual({ ok: false, reason: "empty" });
	});

	it("RV-2.4 rejects whitespace", () => {
		expect(validateReviewTag("fuku shuu", TAG_ROOT)).toEqual({ ok: false, reason: "whitespace" });
		expect(validateReviewTag(" ", TAG_ROOT)).toEqual({ ok: false, reason: "whitespace" });
	});

	it("RV-2.4 rejects a hash", () => {
		expect(validateReviewTag("#fukushuu", TAG_ROOT)).toEqual({ ok: false, reason: "hash" });
	});

	it("RV-2.4 rejects a leading or trailing slash", () => {
		expect(validateReviewTag("/fukushuu", TAG_ROOT)).toEqual({ ok: false, reason: "slash-edge" });
		expect(validateReviewTag("fukushuu/", TAG_ROOT)).toEqual({ ok: false, reason: "slash-edge" });
		expect(validateReviewTag("/", TAG_ROOT)).toEqual({ ok: false, reason: "slash-edge" });
	});

	it("RV-2.4 rejects an empty inner segment", () => {
		expect(validateReviewTag("study//review", TAG_ROOT)).toEqual({ ok: false, reason: "slash-edge" });
	});

	it("RV-2.4 rejects the tag root and paths under it", () => {
		expect(validateReviewTag("manabi", TAG_ROOT)).toEqual({ ok: false, reason: "tag-root" });
		expect(validateReviewTag("Manabi", TAG_ROOT)).toEqual({ ok: false, reason: "tag-root" });
		expect(validateReviewTag("manabi/review", TAG_ROOT)).toEqual({ ok: false, reason: "tag-root" });
	});

	it("RV-2.4 accepts a nested root and NFC-normalises", () => {
		expect(validateReviewTag("study/review", TAG_ROOT)).toEqual({ ok: true, value: "study/review" });
		expect(validateReviewTag("manabix", TAG_ROOT)).toEqual({ ok: true, value: "manabix" });
		expect(validateReviewTag("復習", TAG_ROOT)).toEqual({ ok: true, value: "復習" });
		expect(validateReviewTag("ふくしゅう".normalize("NFD"), TAG_ROOT)).toEqual({ ok: true, value: "ふくしゅう" });
	});
});

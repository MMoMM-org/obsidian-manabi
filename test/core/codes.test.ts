/**
 * Book, chapter and collection codes plus book-folder rendering
 * (SDD Implementation Examples: Chapter numbering, traced).
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
	BOOK_CODE_PATTERN,
	CHAPTER_CODE_PATTERN,
	COLLECTION_CODE_PATTERN,
	alphaSuffix,
	chapterCode,
	chapterTitle,
	nextChapterAfterCreate,
	nextChapterDefault,
	proposeBookCode,
	renderFolderPattern,
	suggestCollectionCode,
	validateBookCode,
	validateCollectionCode,
} from "../../src/core/codes";
import type { NoteSummary } from "../../src/core/types";

function summary(kind: "book" | "chapter", props: Record<string, unknown>): NoteSummary {
	return { path: `${kind}.md`, kind, title: kind, mtime: 0, handsoff: false, tags: [], aliases: [], props };
}

const book = (nextChapter?: unknown): NoteSummary =>
	summary("book", nextChapter === undefined ? {} : { next_chapter: nextChapter });
const chapters = (...nos: unknown[]): NoteSummary[] => nos.map((n) => summary("chapter", { chapter_no: n }));

describe("proposeBookCode (AC-6.2)", () => {
	it.each([
		["Genki", "study", "Vol 1", "GenSV1"],
		["Marugoto", "work", "A1", "MarWA1"],
		["Genki", "utility", "Vol 12", "GenUV12"],
		["Minna", "study", "1", "MinS1"],
		["Minna", "study", "12", "MinS12"],
		["Minna", "study", "Starter", "MinSS"],
		["Go", "study", "", "GoS"],
		["Dai Chi", "study", "Vol 1", "DaiSV1"],
		["げんき", "study", "Vol 1", "BkSV1"],
		["", "work", "", "BkW"],
	] as const)("AC-6.2 %s / %s / %s → %s", (family, type, level, expected) => {
		expect(proposeBookCode({ family, type, level }, [])).toBe(expected);
	});

	it("AC-6.2 appends bijective suffixes A…Z, AA on collision, case-insensitively", () => {
		const input = { family: "Genki", type: "study", level: "Vol 1" } as const;
		expect(proposeBookCode(input, ["gensv1"])).toBe("GenSV1A");
		expect(proposeBookCode(input, ["GenSV1", "GenSV1A"])).toBe("GenSV1B");
		const taken = ["GenSV1", ...Array.from({ length: 26 }, (_, i) => `GenSV1${alphaSuffix(i + 1)}`)];
		expect(proposeBookCode(input, taken)).toBe("GenSV1AA");
	});

	it("AC-6.2 cuts a long base to 16 characters", () => {
		const code = proposeBookCode({ family: "Genki", type: "study", level: "Vol 12345678901234567" }, []);
		expect(code).toBe("GenSV12345678901");
		expect(code).toMatch(BOOK_CODE_PATTERN);
	});

	it("AC-6.2 shortens the base to keep the suffixed code within 16 characters", () => {
		const input = { family: "Genki", type: "study", level: "Vol 12345678901234567" } as const;
		const base = "GenSV12345678901234567";
		expect(proposeBookCode(input, [base.slice(0, 16)])).toBe(`${base.slice(0, 15)}A`);
		const taken = [base.slice(0, 16), ...Array.from({ length: 26 }, (_, i) => base.slice(0, 15) + alphaSuffix(i + 1))];
		expect(proposeBookCode(input, taken)).toBe(`${base.slice(0, 14)}AA`);
	});

	it("always proposes a code that matches the manual pattern and is free", () => {
		fc.assert(
			fc.property(
				fc.string(),
				fc.constantFrom("study", "work", "utility"),
				fc.stringMatching(/^[A-Za-z0-9 ]{0,30}$/),
				fc.array(fc.string()),
				(family, type, level, others) => {
					const unsuffixed = proposeBookCode({ family, type, level }, []);
					const existing = [unsuffixed, ...others];
					const code = proposeBookCode({ family, type, level }, existing);
					expect(code.length).toBeLessThanOrEqual(16);
					expect(code).toMatch(BOOK_CODE_PATTERN);
					expect(existing.map((c) => c.toLowerCase())).not.toContain(code.toLowerCase());
				},
			),
		);
	});
});

describe("alphaSuffix", () => {
	it.each([
		[1, "A"],
		[26, "Z"],
		[27, "AA"],
		[52, "AZ"],
		[53, "BA"],
		[702, "ZZ"],
		[703, "AAA"],
	])("%i → %s", (n, expected) => {
		expect(alphaSuffix(n)).toBe(expected);
	});
});

describe("validateBookCode (AC-6.2)", () => {
	it.each([["GenSV1"], ["ab"], ["A".repeat(16)], ["MSA1"]])("accepts %s", (code) => {
		expect(validateBookCode(code, [])).toEqual({ ok: true, value: code });
	});

	it.each([["a"], ["A".repeat(17)], ["Gen SV1"], ["Gen-SV1"], ["げんき"], [""]])(
		"AC-6.2 rejects %j by pattern",
		(code) => {
			expect(validateBookCode(code, [])).toEqual({ ok: false, reason: "pattern" });
		},
	);

	it("AC-6.2 reports an existing code as duplicate at the field, case-insensitively", () => {
		expect(validateBookCode("msa1", ["MSA1"])).toEqual({ ok: false, reason: "duplicate" });
	});
});

describe("nextChapterDefault (AC-6.4)", () => {
	it.each([
		["gensv1: chapters {0}, stored 1", book(1), chapters(0), 1],
		['msa1: chapters {1, 2}, stored "3"', book("3"), chapters(1, 2), 3],
		["mwa1: chapters {1, 2}, nothing stored", book(), chapters(1, 2), 3],
		["no chapters, stored 0", book(0), [], 0],
		['no chapters, stored "3" coerced', book("3"), [], 3],
		["no chapters, nothing stored", book(), [], 1],
		["no chapters, stored garbage", book("abc"), [], 1],
		["string chapter numbers are coerced", book(9), chapters("4", "2"), 5],
		["non-numeric chapter numbers are ignored", book(7), chapters("x", undefined, null, "", "  ", "\t"), 7],
		["no chapters, stored blank", book("  "), [], 1],
		["numeric strings follow Number(): \"1e3\" and \"-5\"", book(1), chapters("1e3", "-5"), 1001],
	])("AC-6.4 %s → %i", (_label, bookNote, chapterNotes, expected) => {
		expect(nextChapterDefault(bookNote, chapterNotes)).toBe(expected);
	});
});

describe("nextChapterAfterCreate (AC-6.4)", () => {
	it.each([
		["gensv1: {0} + 1", chapters(0), 1, 2],
		["msa1: {1, 2} + 3", chapters(1, 2), 3, 4],
		["mwa1: {1, 2} + 5", chapters(1, 2), 5, 6],
		["mwa1: {1, 2} + 2 (create anyway)", chapters(1, 2), 2, 3],
		["lower number than max", chapters(1, 7), 3, 8],
		["no chapters, create 0", [], 0, 1],
	])("AC-6.4 %s → %i", (_label, chapterNotes, created, expected) => {
		expect(nextChapterAfterCreate(chapterNotes, created)).toBe(expected);
	});
});

describe("chapterCode and chapterTitle (AC-6.4)", () => {
	it.each([
		["GenSV1", 1, "GenSV1C01"],
		["MSA1", 3, "MSA1C03"],
		["MWA1", 5, "MWA1C05"],
		["X1", 0, "X1C00"],
		["X1", 12, "X1C12"],
		["X1", 123, "X1C123"],
	])("AC-6.4 %s + %i → %s", (code, n, expected) => {
		expect(chapterCode(code, n)).toBe(expected);
	});

	it("AC-6.4 previews <BOOKCODE>C<NN> - <title>", () => {
		expect(chapterTitle("GenSV1", 1, "Neue Freunde")).toBe("GenSV1C01 - Neue Freunde");
	});
});

describe("CHAPTER_CODE_PATTERN", () => {
	it("matches every code chapterCode produces for a valid book code", () => {
		fc.assert(
			fc.property(fc.stringMatching(BOOK_CODE_PATTERN), fc.nat(999), (book, n) => {
				expect(chapterCode(book, n)).toMatch(CHAPTER_CODE_PATTERN);
			}),
		);
	});

	it.each(["GenSV1", "GenSV1C", "GenSV1C1", "G!C01", "GenSV1C01 ", "XC01", "GenSV1c01"])("rejects %j", (code) => {
		expect(code).not.toMatch(CHAPTER_CODE_PATTERN);
	});
});

describe("suggestCollectionCode (AC-5.2)", () => {
	it.each([
		["Countries", "countries"],
		["Name suffix", "name-suffix"],
		["  Time & Date!  ", "time-date"],
		["--Time--", "time"],
		["Café Wörter", "cafe-worter"],
		["JLPT N5 (core)", "jlpt-n5-core"],
		["時間", "collection"],
		["", "collection"],
	])("AC-5.2 %j → %s", (title, expected) => {
		expect(suggestCollectionCode(title, [])).toBe(expected);
	});

	it("AC-5.2 suggests a free code on collision", () => {
		expect(suggestCollectionCode("Time", ["time"])).toBe("time-2");
		expect(suggestCollectionCode("Time", ["time", "time-2"])).toBe("time-3");
	});

	it("AC-5.2 always suggests a code matching ^[a-z0-9-]+$", () => {
		fc.assert(
			fc.property(fc.string(), fc.array(fc.string()), (title, existing) => {
				const code = suggestCollectionCode(title, existing);
				expect(code).toMatch(COLLECTION_CODE_PATTERN);
				expect(existing).not.toContain(code);
			}),
		);
	});
});

describe("validateCollectionCode (AC-5.2)", () => {
	it("accepts lowercase letters, digits and hyphens", () => {
		expect(validateCollectionCode("jlpt-n5", [])).toEqual({ ok: true, value: "jlpt-n5" });
	});

	it.each([["Time"], ["time date"], ["時間"], [""], ["a_b"]])("AC-5.2 rejects %j by pattern", (code) => {
		expect(validateCollectionCode(code, [])).toEqual({ ok: false, reason: "pattern" });
	});

	it("AC-5.2 reports a duplicate at the field", () => {
		expect(validateCollectionCode("time", ["time"])).toEqual({ ok: false, reason: "duplicate" });
	});
});

describe("renderFolderPattern (AC-6.3)", () => {
	it.each([
		["{family}/{level}", { family: "Genki", level: "Vol 1" }, "Genki/Vol 1"],
		["{family}", { family: "Genki", level: "Vol 1" }, "Genki"],
		["Books/{family} {level}", { family: "Genki", level: "1" }, "Books/Genki 1"],
		["{family}/{level}", { family: "A/B", level: 'x:y"' }, "AB/xy"],
		["{family}/{level}", { family: "げんき", level: "第1巻" }, "げんき/第1巻"],
		["{family}/{unknown}", { family: "Genki" }, "Genki/{unknown}"],
		["{constructor}", { family: "Genki" }, "{constructor}"],
		["{family}/", { family: "Genki" }, "Genki"],
		["{family}//", { family: "Genki" }, "Genki"],
	])("AC-6.3 %s with %j → %s", (pattern, values, expected) => {
		expect(renderFolderPattern(pattern, values)).toEqual({ ok: true, value: expected });
	});

	it.each([
		["{family}/../x", { family: "Genki" }, "parent"],
		["{family}/{level}", { family: "Genki", level: ".." }, "parent"],
		["./{family}", { family: "Genki" }, "parent"],
		[" ./{family}", { family: "Genki" }, "parent"],
		["{family}/{level}", { family: "Genki", level: " .. " }, "parent"],
		["{family}/{level}", { family: "Genki", level: "." }, "parent"],
		["{family}/{level}", { family: "Genki", level: " . " }, "parent"],
		["{family}//{level}", { family: "Genki", level: "1" }, "empty"],
		["{family}/{level}", { family: "Genki", level: "" }, "empty"],
		["{family}/{level}", { family: "Genki", level: "///" }, "empty"],
		["", {}, "empty"],
		["/{family}", { family: "Genki" }, "absolute"],
		["\\{family}", { family: "Genki" }, "absolute"],
		["C:/{family}", { family: "Genki" }, "absolute"],
	])("AC-6.3 rejects %s with %j: %s", (pattern, values, reason) => {
		expect(renderFolderPattern(pattern, values)).toEqual({ ok: false, reason });
	});
});

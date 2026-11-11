/**
 * Unicode keys, the filename sanitiser and the numbered suffix
 * (SDD System-Wide Patterns: Unicode, Security; ADR-3).
 */

import { describe, expect, it } from "vitest";
import {
	WHOLE_NUMBER,
	errorText,
	FILE_NAME_MAX_UNITS,
	firstFreeName,
	isoDate,
	nfc,
	nfcEquals,
	nk,
	numberedName,
	oneLine,
	pathKey,
	sanitizeFileName,
	tagKey,
} from "../../src/core/text";

const NFD_GA = "が"; // か + combining dakuten
const NFC_GA = "が"; // が
const EMOJI = "\u{1F600}"; // 2 UTF-16 units

describe("nfc", () => {
	it("composes NFD input", () => {
		expect(nfc(NFD_GA)).toBe(NFC_GA);
	});
});

describe("nk", () => {
	it.each([
		["NFD が folds to NFC", `${NFD_GA}っこう`, "がっこう"],
		["Latin upper case folds", "Genki", "genki"],
		["outer whitespace is trimmed", "  たべる  ", "たべる"],
		["accented Latin folds", "École", "école"],
		["half-width katakana stays half-width", "ｶﾀｶﾅ", "ｶﾀｶﾅ"],
		["katakana is not folded to hiragana", "カタカナ", "カタカナ"],
	])("%s", (_name, input, expected) => {
		expect(nk(input)).toBe(expected);
	});

	it.each([
		["ｶﾀｶﾅ vs カタカナ (no NFKC)", "ｶﾀｶﾅ", "カタカナ"],
		["カタカナ vs かたかな (no kana folding)", "カタカナ", "かたかな"],
	])("keeps %s distinct", (_name, a, b) => {
		expect(nk(a)).not.toBe(nk(b));
	});

	it("matches NFD and NFC spellings in either case", () => {
		expect(nk(`${NFD_GA}MBA`)).toBe(nk(`${NFC_GA}mba`));
	});
});

describe("nfcEquals (AC-18.5)", () => {
	it.each([
		["NFD vs NFC", `語彙 - ${NFD_GA}`, `語彙 - ${NFC_GA}`, true],
		["NFC vs NFD", NFC_GA, NFD_GA, true],
		["case is significant", "Books", "books", false],
		["different text", "本", "漢字", false],
	])("%s", (_name, a, b, expected) => {
		expect(nfcEquals(a, b)).toBe(expected);
	});
});

describe("sanitizeFileName (AC-2.5)", () => {
	it.each([
		["backslash", "a\\b", "ab"],
		["slash", "a/b", "ab"],
		["colon", "a:b", "ab"],
		["asterisk", "a*b", "ab"],
		["question mark", "a?b", "ab"],
		["double quote", 'a"b', "ab"],
		["less than", "a<b", "ab"],
		["greater than", "a>b", "ab"],
		["pipe", "a|b", "ab"],
		["hash", "a#b", "ab"],
		["caret", "a^b", "ab"],
		["open bracket", "a[b", "ab"],
		["close bracket", "a]b", "ab"],
		["NUL", "a\u0000b", "ab"],
		["tab", "a\tb", "ab"],
		["newline", "a\nb", "ab"],
		["unit separator", "a\u001Fb", "ab"],
		["DEL", "a\u007Fb", "ab"],
		["C1 control", "a\u0085b", "ab"],
		["all forbidden at once", 'x\\/:*?"<>|#^[]y', "xy"],
	])("removes %s", (_name, input, expected) => {
		expect(sanitizeFileName(input)).toEqual({ ok: true, value: expected });
	});

	it.each([
		["leading dot", ".hidden", "hidden"],
		["several leading dots", "...hidden", "hidden"],
		["trailing dot", "name.", "name"],
		["trailing space", "name ", "name"],
		["trailing dots and spaces", "name. . ", "name"],
		["leading space", "  name", "name"],
		["inner dot kept", "a.b", "a.b"],
		["inner space kept", "食べる 2", "食べる 2"],
		["dot exposed by removal", "#.name", "name"],
	])("handles %s", (_name, input, expected) => {
		expect(sanitizeFileName(input)).toEqual({ ok: true, value: expected });
	});

	it.each([
		["CON", "CON_"],
		["con", "con_"],
		["PRN", "PRN_"],
		["AUX", "AUX_"],
		["NUL", "NUL_"],
		["COM1", "COM1_"],
		["com9", "com9_"],
		["LPT1", "LPT1_"],
		["LPT9", "LPT9_"],
		["CON.txt", "CON_.txt"],
	])("escapes reserved name %s", (input, expected) => {
		expect(sanitizeFileName(input)).toEqual({ ok: true, value: expected });
	});

	it.each([["CONSOLE"], ["COM0"], ["COM10"], ["LPT"], ["ACON"]])("keeps non-reserved %s", (input) => {
		expect(sanitizeFileName(input)).toEqual({ ok: true, value: input });
	});

	it("returns NFC", () => {
		expect(sanitizeFileName(`${NFD_GA}っこう`)).toEqual({ ok: true, value: "がっこう" });
	});

	it("keeps a name of exactly the maximum length", () => {
		const name = "a".repeat(FILE_NAME_MAX_UNITS);
		expect(sanitizeFileName(name)).toEqual({ ok: true, value: name });
	});

	it("caps at 200 UTF-16 units", () => {
		expect(FILE_NAME_MAX_UNITS).toBe(200);
		expect(sanitizeFileName("a".repeat(250))).toEqual({ ok: true, value: "a".repeat(200) });
	});

	it("never splits a surrogate pair at the cap", () => {
		const result = sanitizeFileName(`${"a".repeat(199)}${EMOJI}`);
		expect(result).toEqual({ ok: true, value: "a".repeat(199) });
	});

	it("keeps a surrogate pair that fits exactly", () => {
		const name = `${"a".repeat(198)}${EMOJI}`;
		expect(sanitizeFileName(name)).toEqual({ ok: true, value: name });
	});

	it("keeps a surrogate pair inside a short name", () => {
		const name = `${EMOJI}name`;
		expect(sanitizeFileName(name)).toEqual({ ok: true, value: name });
	});

	it("strips a trailing space exposed by the cap", () => {
		expect(sanitizeFileName(`${"a".repeat(199)} b`)).toEqual({ ok: true, value: "a".repeat(199) });
	});

	it.each([
		["empty", ""],
		["whitespace", "   "],
		["only forbidden", "#/:"],
		["only dots", "..."],
		["only controls", "\u0000\u0001"],
	])("rejects %s input", (_name, input) => {
		expect(sanitizeFileName(input)).toEqual({ ok: false, reason: "empty" });
	});
});

describe("numberedName (AC-2.6)", () => {
	it.each([
		[2, "食べる 2"],
		[3, "食べる 3"],
		[10, "食べる 10"],
	])("suffix %i", (n, expected) => {
		expect(numberedName("食べる", n)).toBe(expected);
	});

	it("shortens the base so the result stays within the cap", () => {
		const result = numberedName("a".repeat(200), 2);
		expect(result).toBe(`${"a".repeat(198)} 2`);
		expect(result.length).toBe(FILE_NAME_MAX_UNITS);
	});

	it("does not split a surrogate pair when shortening", () => {
		expect(numberedName(`${"a".repeat(197)}${EMOJI}`, 2)).toBe(`${"a".repeat(197)} 2`);
	});
});

describe("firstFreeName (AC-2.6)", () => {
	it.each([
		["first free is 2", [], "食べる 2"],
		["skips taken 2", ["食べる 2"], "食べる 3"],
		["skips taken 2 and 3", ["食べる 2", "食べる 3"], "食べる 4"],
	])("%s", (_name, taken, expected) => {
		const set = new Set(taken);
		expect(firstFreeName("食べる", (name) => set.has(name))).toBe(expected);
	});
});

describe("oneLine", () => {
	it.each([
		["trims the ends", "  to eat \t", "to eat"],
		["folds LF", "to eat\nto consume", "to eat to consume"],
		["folds CRLF", "to eat\r\nto consume", "to eat to consume"],
		["folds CR", "to eat\rto consume", "to eat to consume"],
		["folds blank lines and spaces around breaks", "to eat \n\n \t\n to consume", "to eat to consume"],
		["keeps inner spaces and tabs", "a  b\tc", "a  b\tc"],
		["leaves an empty string", "", ""],
		["empties whitespace only", " \n\r\n\t ", ""],
	])("%s", (_label, input, expected) => {
		expect(oneLine(input)).toBe(expected);
	});

	// A quadratic regex takes well over 10 s on 200k whitespace and the linear split a few ms,
	// so the loose 1 s budget survives CPU load and still catches a regression.
	it.each([
		["spaces without a break", `a${" ".repeat(200_000)}b`],
		["spaces and tabs before a break", `a${" \t".repeat(100_000)}\nb`],
		["breaks only", "\n".repeat(200_000)],
	])("stays linear on 200k whitespace (%s)", (_label, input) => {
		const start = performance.now();
		const result = oneLine(input);
		expect(performance.now() - start).toBeLessThan(1000);
		expect(result).not.toMatch(/[\r\n]/);
	});
});

describe("tagKey", () => {
	it("drops one leading # and applies the matching key", () => {
		expect(tagKey("#Manabi/Vocab/Verb")).toBe("manabi/vocab/verb");
		expect(tagKey("  R/Note ")).toBe("r/note");
	});

	it("keeps a # that is not the first character", () => {
		expect(tagKey("R/#x")).toBe("r/#x");
		expect(tagKey("##double")).toBe("#double");
	});
});

describe("errorText", () => {
	it("gives an Error's message and stringifies anything else", () => {
		expect(errorText(new Error("disk full"))).toBe("disk full");
		expect(errorText("plain")).toBe("plain");
		expect(errorText(42)).toBe("42");
	});
});

describe("isoDate", () => {
	it("formats the local calendar date as YYYY-MM-DD with zero padding", () => {
		expect(isoDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
		expect(isoDate(new Date(2026, 10, 11, 0, 0))).toBe("2026-11-11");
	});
});

describe("WHOLE_NUMBER", () => {
	it.each([
		["0", true],
		["12", true],
		["1.5", false],
		["-1", false],
		["", false],
		["1e2", false],
	])("%s → %s", (input, ok) => {
		expect(WHOLE_NUMBER.test(input)).toBe(ok);
	});
});

describe("pathKey", () => {
	it("folds encoding and every letter case, but not whitespace or width", () => {
		expect(pathKey(`Vocab/${NFD_GA}.MD`)).toBe(`vocab/${NFC_GA}.md`);
		expect(pathKey("ΑΒΓ")).toBe("αβγ");
		expect(pathKey(" a ")).toBe(" a ");
		expect(pathKey("ｶﾀｶﾅ")).not.toBe(pathKey("カタカナ"));
	});
});

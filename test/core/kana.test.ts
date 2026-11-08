/** Script detection for titles and readings (SDD core/kana.ts). */

import { describe, expect, it } from "vitest";
import { hasKanji, isKanaOnly, isSingleKanji, uniqueKanji } from "../../src/core/kana";

describe("hasKanji", () => {
	it.each([
		["食べる", true],
		["食", true],
		["たべる", false],
		["タベル", false],
		["taberu", false],
		["", false],
		["人々", true],
		["々", false],
		["〻", false],
	])("hasKanji(%j) = %s", (input, expected) => {
		expect(hasKanji(input)).toBe(expected);
	});
});

describe("isKanaOnly", () => {
	it.each([
		["たべる", true],
		["カタカナ", true],
		["コーヒー", true],
		["ｶﾀｶﾅ", true],
		["ｺｰﾋｰ", true],
		["ﾊﾞｲﾄ", true],
		["ﾊﾟﾝ", true],
		["ｶﾞ", true],
		["ﾞ", false],
		["か゛", true],
		["は゜", true],
		["ひらがなとカタカナ", true],
		["おはよう ございます", true],
		["食べる", false],
		["たべるa", false],
		["taberu", false],
		["", false],
		["   ", false],
		["ー", false],
		["たべる。", false],
	])("isKanaOnly(%j) = %s", (input, expected) => {
		expect(isKanaOnly(input)).toBe(expected);
	});
});

describe("isSingleKanji", () => {
	it.each([
		["食", true],
		[" 食 ", true],
		["\u{20B9F}", true], // 𠮟, outside the BMP
		["食べ", false],
		["食物", false],
		["た", false],
		["々", false],
		["", false],
	])("isSingleKanji(%j) = %s", (input, expected) => {
		expect(isSingleKanji(input)).toBe(expected);
	});
});

describe("uniqueKanji", () => {
	it.each([
		["食べ物", ["食", "物"]],
		["食べ物を食べる", ["食", "物"]],
		["人々", ["人"]],
		["たべる", []],
		["\u{20B9F}る", ["\u{20B9F}"]],
		["", []],
	])("uniqueKanji(%j)", (input, expected) => {
		expect(uniqueKanji(input)).toEqual(expected);
	});
});

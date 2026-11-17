/**
 * Script detection for titles and readings. Iteration marks (々, 〻) count as
 * Han in Unicode but are not kanji a learner creates a note for.
 */

import { nfc } from "./text";

/** Tested against single characters, so no anchors. */
const HAN = /\p{Script=Han}/u;
const ITERATION_MARKS = new Set(["々", "〻"]);
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
/**
 * Kana, whitespace and the Script=Common marks: prolonged sound (ー ｰ) and
 * voicing (゛ ゜ ﾞ ﾟ, full- and half-width).
 */
const KANA_TEXT = /[\p{Script=Hiragana}\p{Script=Katakana}ーｰ゛゜ﾞﾟ\s]/u;

function chars(s: string): string[] {
	return Array.from(nfc(s));
}

function isKanji(ch: string): boolean {
	return HAN.test(ch) && !ITERATION_MARKS.has(ch);
}

export function hasKanji(s: string): boolean {
	return chars(s).some(isKanji);
}

/** Hiragana/katakana (incl. half-width and ー) with optional spaces; at least one kana. */
export function isKanaOnly(s: string): boolean {
	const list = chars(s);
	return list.every((ch) => KANA_TEXT.test(ch)) && list.some((ch) => KANA.test(ch));
}

export function isSingleKanji(s: string): boolean {
	const list = chars(s.trim());
	return list.length === 1 && list.every(isKanji);
}

/** Kanji in order of first appearance. */
export function uniqueKanji(s: string): string[] {
	return [...new Set(chars(s).filter(isKanji))];
}

/**
 * Romaji from kana (ADR-12): wanakana romanises single syllables; everything
 * Revised Hepburn needs beyond that (ん, っ, ー, katakana extensions, ヴ,
 * particles, fixed greetings, macrons) is decided here on kana units, never by
 * rewriting Latin output. Also the optional kana assist for reading fields.
 */

import { toKana, toRomaji as romanizeSyllable } from "wanakana";
import { hasKanji } from "./kana";
import type { RomajiResult } from "./types";

export type RomajiStyle = "doubled" | "macron";

export interface RomajiOptions {
	style: RomajiStyle;
	/** Example sentences: whole-token は / へ / を are particles. */
	sentence: boolean;
}

const FIXED_EXPRESSIONS = new Map([
	["こんにちは", "konnichiwa"],
	["こんばんは", "konbanwa"],
]);

const PARTICLES = new Map([
	["は", "wa"],
	["へ", "e"],
	["を", "o"],
]);

/**
 * Spellings wanakana gets wrong or leaves as kana (keys in hiragana). NFKC
 * has already expanded the ligatures ゟ and ヿ.
 */
const SPELLING = new Map([
	["うぃ", "wi"], ["うぇ", "we"], ["うぉ", "wo"],
	["ゔぁ", "va"], ["ゔぃ", "vi"], ["ゔぇ", "ve"], ["ゔぉ", "vo"],
	["ふぁ", "fa"], ["ふぃ", "fi"], ["ふぇ", "fe"], ["ふぉ", "fo"],
	["てぃ", "ti"], ["てゅ", "tyu"], ["でぃ", "di"], ["でゅ", "dyu"],
	["とぅ", "tu"], ["どぅ", "du"],
	["つぁ", "tsa"], ["つぃ", "tsi"], ["つぇ", "tse"], ["つぉ", "tso"],
	["くぁ", "kwa"], ["くぃ", "kwi"], ["くぇ", "kwe"], ["くぉ", "kwo"], ["くゎ", "kwa"],
	["ぐぁ", "gwa"], ["ぐぃ", "gwi"], ["ぐぇ", "gwe"], ["ぐぉ", "gwo"], ["ぐゎ", "gwa"],
	["すぃ", "si"], ["ずぃ", "zi"], ["いぇ", "ye"],
	["しぇ", "she"], ["ちぇ", "che"], ["じぇ", "je"],
	["ゎ", "wa"], ["ゕ", "ka"], ["ゖ", "ke"],
]);

/** Katakana without a one-to-one hiragana code point. */
const KATAKANA_SPECIAL = new Map([
	["ヷ", "ゔぁ"], ["ヸ", "ゔぃ"], ["ヹ", "ゔぇ"], ["ヺ", "ゔぉ"],
	["ヽ", "ゝ"], ["ヾ", "ゞ"],
]);

const YOON = new Set(["ゃ", "ゅ", "ょ"]);
/** Kana that lengthen a preceding vowel (い never does: ii stays). */
const LENGTHENING_KANA = new Set(["あ", "う", "え", "お"]);
/** Hiragana vowel pairs written with a macron (ii and ei stay). */
const MACRON_PAIRS = new Set(["aa", "uu", "ee", "oo", "ou"]);
const VOWELS = "aiueo";
const MACRONS = "āīūēō";
const VOWEL_END = /[aeiou]$/;
const VOWEL_OR_Y_START = /^[aeiouy]/;
const CONSONANT_START = /^[bcdfghjklmnpqrstvwxz]/;
const SENTENCE_SEPARATOR = /([\s、。])/u;

/**
 * `syllable` covers every character that is not ん, っ or ー, Latin included.
 * `unrepeatable` is an iteration mark with no kana syllable right before it.
 */
type Unit =
	| { kind: "syllable"; kana: string; text: string }
	| { kind: "n" }
	| { kind: "sokuon" }
	| { kind: "long" }
	| { kind: "unrepeatable" };

/**
 * Romaji for a kana reading. Kanji input is refused (AC-12.3), and so is an
 * iteration mark with nothing to repeat, rather than dropping it (AC-7.3).
 */
export function toRomaji(kana: string, opts: RomajiOptions): RomajiResult {
	// ADR-3's "no NFKC" covers matching keys only; romaji input is NFKC-folded.
	const input = kana.normalize("NFKC").trim();
	if (hasKanji(input)) return { ok: false, reason: "kanji" };
	if (input === "") return { ok: false, reason: "empty" };
	const hiragana = toHiragana(input);
	const tokens = opts.sentence ? hiragana.split(SENTENCE_SEPARATOR) : [hiragana];
	const parts: string[] = [];
	for (const token of tokens) {
		const word = FIXED_EXPRESSIONS.get(token) ?? (opts.sentence ? PARTICLES.get(token) : undefined);
		const units = word === undefined ? [...segment(token)] : [];
		if (units.some((unit) => unit.kind === "unrepeatable")) return { ok: false, reason: "unsupported" };
		parts.push(word ?? render(units, opts.style));
	}
	return { ok: true, value: parts.join("") };
}

/**
 * Inputs the macOS Japanese IME accepts that wanakana does not. One shared
 * object: wanakana memoises its mapping tree per object identity.
 */
const MACOS_INPUTS: Readonly<Record<string, string>> = withSokuon({
	wyi: "ゐ",
	wye: "ゑ",
	hwa: "ふぁ",
	hwi: "ふぃ",
	hwe: "ふぇ",
	hwo: "ふぉ",
	dzu: "づ",
});

/** wanakana adds no っ to custom inputs, so the doubled forms (`wwyi` → っゐ) are listed too. */
function withSokuon(inputs: Record<string, string>): Record<string, string> {
	const doubled = Object.entries(inputs).map(([romaji, kana]): [string, string] => [romaji.charAt(0) + romaji, "っ" + kana]);
	return { ...inputs, ...Object.fromEntries<string>(doubled) };
}

/** Kana assist: Latin typed into a reading field becomes kana; kana stays. */
export function kanaAssist(input: string): string {
	return toKana(input, { IMEMode: true, customKanaMapping: MACOS_INPUTS });
}

function toHiragana(s: string): string {
	return Array.from(s, (ch) => {
		const special = KATAKANA_SPECIAL.get(ch);
		if (special !== undefined) return special;
		const cp = ch.codePointAt(0) ?? 0;
		return cp >= 0x30a1 && cp <= 0x30f6 ? String.fromCodePoint(cp - 0x60) : ch;
	}).join("");
}

function syllable(kana: string): Unit {
	return { kind: "syllable", kana, text: SPELLING.get(kana) ?? romanizeSyllable(kana) };
}

/** ゞ: the previous syllable with a voiced first kana, if it has one. */
function voiced(kana: string): string {
	const composed = (kana.charAt(0) + "゙").normalize("NFC");
	return composed.length === 1 ? composed + kana.slice(1) : kana;
}

function macron(out: string, vowel: string): string {
	return out.slice(0, -1) + MACRONS.charAt(VOWELS.indexOf(vowel));
}

function* segment(token: string): Generator<Unit> {
	const chars = Array.from(token);
	/** Kana syllable an iteration mark repeats; null after ん, っ, ー or non-kana. */
	let lastKana: string | null = null;
	for (let i = 0; i < chars.length; i++) {
		const ch = chars[i] ?? "";
		if (ch === "ゝ" || ch === "ゞ") {
			yield lastKana === null ? { kind: "unrepeatable" } : syllable(ch === "ゞ" ? voiced(lastKana) : lastKana);
			continue;
		}
		if (ch === "ん") yield { kind: "n" };
		else if (ch === "っ") yield { kind: "sokuon" };
		else if (ch === "ー") yield { kind: "long" };
		else {
			// wanakana romanises any other kana + yōon pair the same as its halves.
			const pair = chars.slice(i, i + 2).join("");
			const kana = SPELLING.has(pair) || (YOON.has(pair.charAt(1)) && !SPELLING.has(ch)) ? pair : ch;
			i += Array.from(kana).length - 1;
			yield syllable(kana);
			if (isKana(ch)) {
				lastKana = kana;
				continue;
			}
		}
		lastKana = null;
	}
}

/** Hiragana syllable kana (katakana is already folded to hiragana). */
function isKana(ch: string): boolean {
	const cp = ch.codePointAt(0) ?? 0;
	return cp >= 0x3041 && cp <= 0x3096;
}

function render(segments: Iterable<Unit>, style: RomajiStyle): string {
	const units = [...segments];
	let out = "";
	/** Vowel the doubled spelling ends in; "" when it ends in anything else. */
	let lastVowel = "";
	units.forEach((unit, i) => {
		const next = units[i + 1];
		const nextText = next?.kind === "syllable" ? next.text : "";
		switch (unit.kind) {
			case "syllable":
				if (style === "macron" && out.endsWith(lastVowel) && LENGTHENING_KANA.has(unit.kana) && MACRON_PAIRS.has(lastVowel + unit.text)) {
					out = macron(out, lastVowel);
					lastVowel = unit.text;
				} else {
					out += unit.text;
					lastVowel = VOWEL_END.test(unit.text) ? unit.text.slice(-1) : "";
				}
				return;
			case "n":
				out += VOWEL_OR_Y_START.test(nextText) ? "n'" : "n";
				break;
			case "sokuon":
				out += CONSONANT_START.test(nextText) ? (nextText.startsWith("ch") ? "t" : nextText.charAt(0)) : "'";
				break;
			case "long":
				if (lastVowel === "") out += "-";
				else out = style === "macron" && out.endsWith(lastVowel) ? macron(out, lastVowel) : out + lastVowel;
				return;
		}
		lastVowel = "";
	});
	return out;
}

/** Romaji (SDD core/romaji.ts, ADR-12; research §6.2 golden table). */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { kanaAssist, toRomaji } from "../../src/core/romaji";

const WORD = { style: "doubled", sentence: false } as const;
const WORD_MACRON = { style: "macron", sentence: false } as const;
const SENTENCE = { style: "doubled", sentence: true } as const;
const SENTENCE_MACRON = { style: "macron", sentence: true } as const;

function romaji(kana: string, opts: Parameters<typeof toRomaji>[1] = WORD): string {
	const res = toRomaji(kana, opts);
	if (!res.ok) throw new Error(`expected romaji for ${kana}, got ${res.reason}`);
	return res.value;
}

/** [kana, doubled, macron] — macron equals doubled where no long vowel occurs. */
const GOLDEN: Array<[string, string, string]> = [
	["とうきょう", "toukyou", "tōkyō"],
	["コーヒー", "koohii", "kōhī"],
	["おおきい", "ookii", "ōkii"],
	["おかあさん", "okaasan", "okāsan"],
	["ゆうびん", "yuubin", "yūbin"],
	["きって", "kitte", "kitte"],
	["がっこう", "gakkou", "gakkō"],
	["ざっし", "zasshi", "zasshi"],
	["まっちゃ", "matcha", "matcha"],
	["こんや", "kon'ya", "kon'ya"],
	["ほんい", "hon'i", "hon'i"],
	["ほんの", "honno", "honno"],
	["しんにち", "shinnichi", "shinnichi"],
	["きょう", "kyou", "kyō"],
	["しゅくだい", "shukudai", "shukudai"],
	["じゃあ", "jaa", "jā"],
	["ねえ", "nee", "nē"],
	["せんせい", "sensei", "sensei"],
	["ティ", "ti", "ti"],
	["ティー", "tii", "tī"],
	["ファイル", "fairu", "fairu"],
	["ディズニー", "dizunii", "dizunī"],
	["ウェブ", "webu", "webu"],
	["ヴァイオリン", "vaiorin", "vaiorin"],
	["ヴ", "vu", "vu"],
	["ヴェ", "ve", "ve"],
	["ヷ", "va", "va"],
	["トゥ", "tu", "tu"],
	["ドゥ", "du", "du"],
	["ツァ", "tsa", "tsa"],
	["フォ", "fo", "fo"],
	["イェ", "ye", "ye"],
	["クァ", "kwa", "kwa"],
	["デュ", "dyu", "dyu"],
	["チェ", "che", "che"],
	["ビール", "biiru", "bīru"],
	["ラーメン", "raamen", "rāmen"],
	["あっ", "a'", "a'"],
	["っ", "'", "'"],
	["ー", "-", "-"],
	["つづく", "tsuzuku", "tsuzuku"],
	["ちぢむ", "chijimu", "chijimu"],
	["はな", "hana", "hana"],
	["かな", "kana", "kana"],
	["こんにちは", "konnichiwa", "konnichiwa"],
	["こんばんは", "konbanwa", "konbanwa"],
	["ｺｰﾋｰ", "koohii", "kōhī"],
	["いすゞ", "isuzu", "isuzu"],
	["ゎ", "wa", "wa"],
	["ヶ", "ke", "ke"],
	["ヵ", "ka", "ka"],
];

describe("toRomaji golden table", () => {
	it("has at least 30 rows", () => {
		expect(GOLDEN.length).toBeGreaterThanOrEqual(30);
	});

	it.each(GOLDEN)("AC-7.1 AC-7.2 AC-7.3 %s → %s / %s", (kana, doubled, macron) => {
		expect(toRomaji(kana, WORD)).toEqual({ ok: true, value: doubled });
		expect(toRomaji(kana, WORD_MACRON)).toEqual({ ok: true, value: macron });
	});
});

/** Every extension spelling (ADR-12), in katakana as usually written. */
const EXTENSIONS: Array<[string, string]> = [
	["ウィ", "wi"], ["ウェ", "we"], ["ウォ", "wo"],
	["ヴァ", "va"], ["ヴィ", "vi"], ["ヴェ", "ve"], ["ヴォ", "vo"],
	["ヸ", "vi"], ["ヹ", "ve"], ["ヺ", "vo"],
	["ファ", "fa"], ["フィ", "fi"], ["フェ", "fe"], ["フォ", "fo"],
	["ティ", "ti"], ["テュ", "tyu"], ["ディ", "di"], ["デュ", "dyu"],
	["トゥ", "tu"], ["ドゥ", "du"],
	["ツァ", "tsa"], ["ツィ", "tsi"], ["ツェ", "tse"], ["ツォ", "tso"],
	["クァ", "kwa"], ["クィ", "kwi"], ["クェ", "kwe"], ["クォ", "kwo"], ["クヮ", "kwa"],
	["グァ", "gwa"], ["グィ", "gwi"], ["グェ", "gwe"], ["グォ", "gwo"], ["グヮ", "gwa"],
	["スィ", "si"], ["ズィ", "zi"], ["イェ", "ye"],
	["シェ", "she"], ["チェ", "che"], ["ジェ", "je"],
	["ヮ", "wa"], ["ヵ", "ka"], ["ヶ", "ke"], ["ゟ", "yori"], ["ヿ", "koto"],
	["キァ", "kia"], ["ギャ", "gya"], ["ゔゃ", "vya"],
];

describe("toRomaji extensions", () => {
	it.each(EXTENSIONS)("AC-7.3 %s → %s", (kana, expected) => {
		expect(toRomaji(kana, WORD)).toEqual({ ok: true, value: expected });
	});
});

describe("toRomaji words", () => {
	it("AC-7.3 keeps は, へ and を as ha, he and wo outside sentences", () => {
		expect(romaji("は")).toBe("ha");
		expect(romaji("へ")).toBe("he");
		expect(romaji("を")).toBe("wo");
	});

	it("passes Latin, digits and punctuation through", () => {
		expect(romaji("ABC 12")).toBe("ABC 12");
		expect(romaji("あっ!")).toBe("a'!");
		expect(romaji("ほん。")).toBe("hon.");
		expect(romaji("😀あ")).toBe("😀a");
		expect(romaji("🍣ねこ")).toBe("🍣neko");
	});

	it("trims surrounding whitespace", () => {
		expect(romaji("  たべる ")).toBe("taberu");
	});

	it("writes ' for っ before ん, ー, a vowel or a non-kana character", () => {
		expect(romaji("っん")).toBe("'n");
		expect(romaji("っー")).toBe("'-");
		expect(romaji("あっあ")).toBe("a'a");
		expect(romaji("っっか")).toBe("'kka");
	});

	it("writes - for ー without a preceding vowel", () => {
		expect(romaji("んー")).toBe("n-");
		expect(romaji("A ー")).toBe("A -");
	});

	it("does not merge a vowel after ん, っ or a long vowel into a macron", () => {
		expect(romaji("ほんお", WORD_MACRON)).toBe("hon'o");
		expect(romaji("おおお", WORD_MACRON)).toBe("ōo");
		expect(romaji("おーお", WORD_MACRON)).toBe("ōo");
		expect(romaji("おい", WORD_MACRON)).toBe("oi");
		expect(romaji("いい", WORD_MACRON)).toBe("ii");
		expect(romaji("えい", WORD_MACRON)).toBe("ei");
	});

	it("doubles ー and macronises every vowel", () => {
		expect(romaji("アー", WORD_MACRON)).toBe("ā");
		expect(romaji("イー", WORD_MACRON)).toBe("ī");
		expect(romaji("ウー", WORD_MACRON)).toBe("ū");
		expect(romaji("エー", WORD_MACRON)).toBe("ē");
		expect(romaji("オー", WORD_MACRON)).toBe("ō");
		expect(romaji("エー")).toBe("ee");
	});

	it("repeats the previous kana for ゝ and voices it for ゞ", () => {
		expect(romaji("ここゝ")).toBe("kokoko");
		expect(romaji("すゞき")).toBe("suzuki");
		expect(romaji("ココヽ")).toBe("kokoko");
		expect(romaji("スヾキ")).toBe("suzuki");
		expect(romaji("きゃゞ")).toBe("kyagya");
		expect(romaji("あゞ")).toBe("aa");
		expect(romaji("ぁゝ")).toBe("aa");
		expect(romaji("ゖゝ")).toBe("keke");
	});

	it("writes - for ー after a Latin consonant", () => {
		expect(romaji("kー")).toBe("k-");
	});

	it("spells the ligatures ゟ and ヿ", () => {
		expect(romaji("ゟ")).toBe("yori");
		expect(romaji("ヿ")).toBe("koto");
	});
});

describe("toRomaji sentences", () => {
	it.each([
		["わたし は がくせい です", "watashi wa gakusei desu"],
		["ほん を よむ", "hon o yomu"],
		["がっこう へ いく", "gakkou e iku"],
		["はな は きれい", "hana wa kirei"],
		["わたし は、がくせい。", "watashi wa,gakusei."],
		["こんにちは、せんせい", "konnichiwa,sensei"],
		["ハ ヘ ヲ", "wa e o"],
	])("AC-7.4 %s → %s", (kana, expected) => {
		expect(toRomaji(kana, SENTENCE)).toEqual({ ok: true, value: expected });
	});

	it("AC-7.4 applies the macron style to sentences", () => {
		expect(romaji("がっこう へ いく", SENTENCE_MACRON)).toBe("gakkō e iku");
	});

	it("AC-7.4 treats a particle followed by more kana as an ordinary word", () => {
		expect(romaji("はは は", SENTENCE)).toBe("haha wa");
		expect(romaji("をを", SENTENCE)).toBe("wowo");
	});
});

describe("toRomaji refusals", () => {
	it.each(["食べる", "たべ物", "ほん を 読む"])("AC-12.3 never romanises kanji: %s", (input) => {
		expect(toRomaji(input, WORD)).toEqual({ ok: false, reason: "kanji" });
		expect(toRomaji(input, SENTENCE)).toEqual({ ok: false, reason: "kanji" });
	});

	it.each(["ゝ", "ゞか", "ヽ", "ヾ", "かんゝ", "かっゝ", "かーゝ", "Aゝ", "😀ゝ", "かな ゝ"])(
		"AC-7.3 refuses an iteration mark with nothing to repeat: %s",
		(input) => {
			expect(toRomaji(input, WORD)).toEqual({ ok: false, reason: "unsupported" });
			expect(toRomaji(input, SENTENCE)).toEqual({ ok: false, reason: "unsupported" });
		},
	);

	it.each(["", "   ", "\n"])("reports empty input %j", (input) => {
		expect(toRomaji(input, WORD)).toEqual({ ok: false, reason: "empty" });
	});
});

// ── Properties ──────────────────────────────────────────────────────────

const HIRAGANA = Array.from({ length: 0x3096 - 0x3041 + 1 }, (_, i) => String.fromCodePoint(0x3041 + i));
const KANA_CHARS = [...HIRAGANA, "ー", "ゝ", "ゞ", "ゟ"];
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;

function toKatakana(s: string): string {
	return Array.from(s, (ch) => {
		const cp = ch.codePointAt(0) ?? 0;
		return cp >= 0x3041 && cp <= 0x3096 ? String.fromCodePoint(cp + 0x60) : ch;
	}).join("");
}

/** May start with ゝ/ゞ, which toRomaji refuses. */
const kanaString = fc
	.array(fc.constantFrom(...KANA_CHARS), { minLength: 1, maxLength: 12 })
	.map((cs) => cs.join(""));
const style = fc.constantFrom("doubled" as const, "macron" as const);
const sentence = fc.boolean();

/** Doubled spelling regex for a macron spelling (ō may stand for oo or ou). */
function doubledPattern(macron: string): RegExp {
	const body = Array.from(macron, (ch) => {
		switch (ch) {
			case "ā": return "aa";
			case "ī": return "ii";
			case "ū": return "uu";
			case "ē": return "ee";
			case "ō": return "o[ou]";
			default: return ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		}
	}).join("");
	return new RegExp(`^${body}$`, "u");
}

describe("toRomaji properties", () => {
	it("AC-7.3 output contains no kana", () => {
		fc.assert(
			fc.property(kanaString, style, sentence, (s, st, sen) => {
				const res = toRomaji(s, { style: st, sentence: sen });
				return res.ok ? !KANA.test(res.value) : res.reason === "unsupported";
			}),
		);
	});

	it("AC-7.3 hiragana and katakana give equal output", () => {
		fc.assert(
			fc.property(kanaString, style, sentence, (s, st, sen) => {
				const opts = { style: st, sentence: sen };
				expect(toRomaji(toKatakana(s), opts)).toEqual(toRomaji(s, opts));
			}),
		);
	});

	it("AC-7.2 macron equals doubled with vowel substitution only", () => {
		fc.assert(
			fc.property(kanaString, sentence, (s, sen) => {
				fc.pre(toRomaji(s, { style: "doubled", sentence: sen }).ok);
				const doubled = romaji(s, { style: "doubled", sentence: sen });
				const macron = romaji(s, { style: "macron", sentence: sen });
				expect(doubled).toMatch(doubledPattern(macron));
			}),
		);
	});

	it("AC-7.3 no kana is dropped: every kana on its own yields output or a refusal", () => {
		fc.assert(
			fc.property(fc.array(fc.constantFrom(...KANA_CHARS), { minLength: 1, maxLength: 12 }), style, (cs, st) => {
				const res = toRomaji(cs.join(" "), { style: st, sentence: false });
				if (cs.some((c) => c === "ゝ" || c === "ゞ")) {
					expect(res).toEqual({ ok: false, reason: "unsupported" });
					return;
				}
				const parts = romaji(cs.join(" "), { style: st, sentence: false }).split(" ");
				expect(parts).toHaveLength(cs.length);
				expect(parts.every((p) => p.length > 0)).toBe(true);
			}),
		);
	});

	it("AC-7.3 no kana is dropped: an iteration mark either repeats or refuses", () => {
		fc.assert(
			fc.property(kanaString, style, sentence, (s, st, sen) => {
				const res = toRomaji(s, { style: st, sentence: sen });
				if (res.ok) return;
				expect(res.reason).toBe("unsupported");
				expect(s).toMatch(/[ゝゞ]/u);
			}),
		);
	});

	it("AC-7.3 no kana is dropped: plain syllables concatenate", () => {
		const plain: Array<[string, string]> = [
			["か", "ka"], ["し", "shi"], ["つ", "tsu"], ["ね", "ne"], ["ふ", "fu"],
			["み", "mi"], ["や", "ya"], ["る", "ru"], ["わ", "wa"], ["ぎ", "gi"],
			["ず", "zu"], ["で", "de"], ["ぼ", "bo"], ["ぴ", "pi"], ["きゃ", "kya"],
			["しょ", "sho"], ["ちゅ", "chu"], ["ファ", "fa"], ["ティ", "ti"], ["ヴォ", "vo"],
		];
		fc.assert(
			fc.property(fc.array(fc.constantFrom(...plain), { minLength: 1, maxLength: 10 }), (ms) => {
				expect(romaji(ms.map((m) => m[0]).join(""))).toBe(ms.map((m) => m[1]).join(""));
			}),
		);
	});

	it("AC-7.3 はな and かな never get an apostrophe", () => {
		const noApostropheSource = fc
			.array(fc.constantFrom(...KANA_CHARS.filter((c) => c !== "ん" && c !== "っ")), { maxLength: 6 })
			.map((cs) => cs.join(""));
		fc.assert(
			fc.property(noApostropheSource, fc.constantFrom("はな", "かな", "ハナ", "カナ"), noApostropheSource, style, sentence, (a, w, b, st, sen) => {
				const res = toRomaji(a + w + b, { style: st, sentence: sen });
				fc.pre(res.ok);
				expect(res.ok && res.value).not.toContain("'");
			}),
		);
	});
});

// ── Kana assist ─────────────────────────────────────────────────────────

describe("kanaAssist", () => {
	it.each([
		["taberu", "たべる"],
		["konnnichiha", "こんにちは"],
		["kon'ya", "こんや"],
		["kitte", "きって"],
		["たべる", "たべる"],
		["コーヒー", "コーヒー"],
		["たべru", "たべる"],
		["", ""],
	])("converts %j to %j", (input, expected) => {
		expect(kanaAssist(input)).toBe(expected);
	});

	it.each([
		["wyi", "ゐ"],
		["wye", "ゑ"],
		["hwa", "ふぁ"],
		["hwi", "ふぃ"],
		["hwe", "ふぇ"],
		["hwo", "ふぉ"],
		["dzu", "づ"],
		["WYI", "ヰ"],
		["HWA", "ファ"],
		["DZU", "ヅ"],
		["hwahwi", "ふぁふぃ"],
		["wwyi", "っゐ"],
	])("accepts the macOS input %j as %j", (input, expected) => {
		expect(kanaAssist(input)).toBe(expected);
	});

	it("keeps the existing inputs next to the macOS ones", () => {
		expect(kanaAssist("wi")).toBe("うぃ");
		expect(kanaAssist("du")).toBe("づ");
		expect(kanaAssist("fa")).toBe("ふぁ");
		expect(kanaAssist("ha")).toBe("は");
		expect(kanaAssist("wo")).toBe("を");
	});

	it("keeps a trailing n while typing so にゃ stays reachable", () => {
		expect(kanaAssist("kon")).toBe("こn");
		expect(kanaAssist("konn")).toBe("こん");
	});

	it("leaves any kana-only input unchanged", () => {
		fc.assert(
			fc.property(kanaString, (s) => {
				expect(kanaAssist(s)).toBe(s);
			}),
		);
	});
});

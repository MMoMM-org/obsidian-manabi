/**
 * The demo vault's "Romaji input table" note (scripts/README.md,
 * "build-demo-vault"): which romaji Manabi's kana assist (`kanaAssist`,
 * src/core/romaji.ts) turns into which kana. The kana layout is fixed here;
 * every input is found by running `kanaAssist` over generated candidates, so
 * the table always matches Manabi. Dev-only.
 */

import { kanaAssist } from "../../src/core/romaji";

export const ROMAJI_TABLE_TITLE = "Romaji input table";

type Group = "Base" | "Voiced" | "Semi-voiced" | "Yōon" | "Small" | "Extended";

interface Row {
	/** The row's first kana (あ, か, …). */
	name: string;
	groups: ReadonlyArray<[Group, readonly string[]]>;
}

const split = (s: string): string[] => s.split(" ");

/** Rows in gojūon order; kana Manabi produces for no input show “—”. */
export const LAYOUT: readonly Row[] = [
	{
		name: "あ",
		groups: [
			["Base", split("あ い う え お")],
			["Small", split("ぁ ぃ ぅ ぇ ぉ")],
			["Extended", split("いぇ うぁ うぃ うぇ うぉ ゔ ゔぁ ゔぃ ゔぇ ゔぉ ゔゃ ゔゅ ゔょ")],
		],
	},
	{
		name: "か",
		groups: [
			["Base", split("か き く け こ")],
			["Voiced", split("が ぎ ぐ げ ご")],
			["Yōon", split("きゃ きゅ きょ ぎゃ ぎゅ ぎょ")],
			["Small", split("ヵ ヶ")],
			["Extended", split("くぁ くぃ くぅ くぇ くぉ ぐぁ ぐぃ ぐぅ ぐぇ ぐぉ")],
		],
	},
	{
		name: "さ",
		groups: [
			["Base", split("さ し す せ そ")],
			["Voiced", split("ざ じ ず ぜ ぞ")],
			["Yōon", split("しゃ しゅ しょ じゃ じゅ じょ")],
			["Extended", split("しぇ じぇ すぁ すぃ すぅ すぇ すぉ")],
		],
	},
	{
		name: "た",
		groups: [
			["Base", split("た ち つ て と")],
			["Voiced", split("だ ぢ づ で ど")],
			["Yōon", split("ちゃ ちゅ ちょ ぢゃ ぢゅ ぢょ")],
			["Small", split("っ")],
			["Extended", split("ちぇ つぁ つぃ つぇ つぉ てゃ てぃ てゅ てぇ てょ でゃ でぃ でゅ でぇ でょ とぁ とぃ とぅ とぇ とぉ どぁ どぃ どぅ どぇ どぉ")],
		],
	},
	{ name: "な", groups: [["Base", split("な に ぬ ね の")], ["Yōon", split("にゃ にゅ にょ")]] },
	{
		name: "は",
		groups: [
			["Base", split("は ひ ふ へ ほ")],
			["Voiced", split("ば び ぶ べ ぼ")],
			["Semi-voiced", split("ぱ ぴ ぷ ぺ ぽ")],
			["Yōon", split("ひゃ ひゅ ひょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ")],
			["Extended", split("ふぁ ふぃ ふぅ ふぇ ふぉ ふゃ ふゅ ふょ")],
		],
	},
	{ name: "ま", groups: [["Base", split("ま み む め も")], ["Yōon", split("みゃ みゅ みょ")]] },
	{ name: "や", groups: [["Base", split("や ゆ よ")], ["Small", split("ゃ ゅ ょ")]] },
	{ name: "ら", groups: [["Base", split("ら り る れ ろ")], ["Yōon", split("りゃ りゅ りょ")]] },
	{ name: "わ", groups: [["Base", split("わ を")], ["Small", split("ゎ")], ["Extended", split("ゐ ゑ")]] },
	{ name: "ん", groups: [["Base", split("ん")]] },
];

const VOWELS = split("a i u e o");
/** Consonant spellings tried before each vowel: single letters and the clusters romaji input methods use. */
const ONSETS = [
	"",
	..."bcdfghjklmnpqrstvwxyz",
	...split("ky gy sy zy jy ty cy dy ny hy by py my ry fy vy ly xy sh ch ts th dh wh kw gw qw tw dw sw hw fw zw xk lk xts lts xt lt xw lw wy dz"),
];
/** Inputs that are not onset + vowel. */
const SPECIAL = split("n nn n' xn xtu ltu xtsu ltsu xka lka xke lke xwa lwa xya lya xyu lyu xyo lyo");

/** Every candidate input, each once. */
export function candidates(): string[] {
	return [...new Set([...ONSETS.flatMap((o) => VOWELS.map((v) => o + v)), ...SPECIAL])];
}

function byInput(a: string, b: string): number {
	return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

/** Kana → the inputs `kanaAssist` turns into exactly that kana, shortest first. */
export function inputsByKana(): Map<string, string[]> {
	const out = new Map<string, string[]>();
	for (const input of candidates()) {
		const kana = kanaAssist(input);
		out.set(kana, [...(out.get(kana) ?? []), input]);
	}
	for (const list of out.values()) list.sort(byInput);
	return out;
}

/**
 * Inputs of the macOS Japanese input method's romaji table (as commonly
 * documented) with the kana they give there; `romajiGaps` lists the ones
 * Manabi's kana assist turns into something else.
 */
export const MACOS_INPUTS: ReadonlyArray<[string, string]> = [
	["la", "ぁ"], ["li", "ぃ"], ["lu", "ぅ"], ["le", "ぇ"], ["lo", "ぉ"],
	["lya", "ゃ"], ["lyu", "ゅ"], ["lyo", "ょ"], ["ltu", "っ"], ["ltsu", "っ"], ["lwa", "ゎ"],
	["xka", "ヵ"], ["xke", "ヶ"],
	["wyi", "ゐ"], ["wye", "ゑ"], ["wu", "う"], ["ye", "いぇ"],
	["wha", "うぁ"], ["whi", "うぃ"], ["whe", "うぇ"], ["who", "うぉ"],
	["va", "ゔぁ"], ["vi", "ゔぃ"], ["vu", "ゔ"], ["ve", "ゔぇ"], ["vo", "ゔぉ"],
	["vya", "ゔゃ"], ["vyu", "ゔゅ"], ["vyo", "ゔょ"],
	["qa", "くぁ"], ["qi", "くぃ"], ["qe", "くぇ"], ["qo", "くぉ"], ["kwa", "くぁ"], ["gwa", "ぐぁ"],
	["swa", "すぁ"], ["swi", "すぃ"], ["swu", "すぅ"], ["swe", "すぇ"], ["swo", "すぉ"],
	["tsa", "つぁ"], ["tsi", "つぃ"], ["tse", "つぇ"], ["tso", "つぉ"],
	["tha", "てゃ"], ["thi", "てぃ"], ["thu", "てゅ"], ["the", "てぇ"], ["tho", "てょ"],
	["dha", "でゃ"], ["dhi", "でぃ"], ["dhu", "でゅ"], ["dhe", "でぇ"], ["dho", "でょ"],
	["twa", "とぁ"], ["twi", "とぃ"], ["twu", "とぅ"], ["twe", "とぇ"], ["two", "とぉ"],
	["dwa", "どぁ"], ["dwi", "どぃ"], ["dwu", "どぅ"], ["dwe", "どぇ"], ["dwo", "どぉ"],
	["fa", "ふぁ"], ["fi", "ふぃ"], ["fe", "ふぇ"], ["fo", "ふぉ"], ["fya", "ふゃ"], ["fyu", "ふゅ"], ["fyo", "ふょ"],
	["hwa", "ふぁ"], ["hwi", "ふぃ"], ["hwe", "ふぇ"], ["hwo", "ふぉ"],
	["cya", "ちゃ"], ["cyu", "ちゅ"], ["cyo", "ちょ"], ["jya", "じゃ"], ["zya", "じゃ"], ["dya", "ぢゃ"],
	["dzu", "づ"], ["xn", "ん"], ["nn", "ん"], ["n'", "ん"],
];

export interface RomajiGap {
	input: string;
	macos: string;
	manabi: string;
}

/** The macOS inputs Manabi's kana assist does not turn into the same kana. */
export function romajiGaps(): RomajiGap[] {
	return MACOS_INPUTS.map(([input, macos]) => ({ input, macos, manabi: kanaAssist(input) })).filter((g) => g.manabi !== g.macos);
}

function cell(inputs: readonly string[] | undefined): string {
	return inputs === undefined || inputs.length === 0 ? "—" : inputs.map((i) => `\`${i}\``).join(", ");
}

/** An example of `kanaAssist`, as `input` → kana. */
function example(input: string): string {
	return `\`${input}\` → ${kanaAssist(input)}`;
}

/** The note's text: frontmatter, notes on っ and ん, one table per row. */
export function romajiTableNote(): string {
	const inputs = inputsByKana();
	const sections = LAYOUT.map((row) => {
		const lines = row.groups.flatMap(([group, kana]) => kana.map((k) => `| ${group} | ${k} | ${cell(inputs.get(k))} |`));
		return [`## ${row.name} row`, "", "| Group | Kana | Input |", "| --- | --- | --- |", ...lines].join("\n");
	});
	return `---
tags:
  - documentation
description: The romaji Manabi's kana assist turns into kana, generated from Manabi itself.
---

With **Romaji-to-kana typing help** on (Settings → Manabi → Romaji), Latin letters typed into a reading field
become kana as you type. This table lists, for each kana, the inputs that produce it. It is generated by running
Manabi's own conversion, so it always matches what Manabi does. Upper-case letters give katakana
(${example("KA")}).

## Doubled consonants and ん

- **っ (small tsu):** double the consonant: ${example("kka")}, ${example("tta")}, ${example("ppa")},
  ${example("ccha")}. On its own: ${cell(inputs.get("っ"))}.
- **ん:** ${example("nn")} and ${example("n'")} always give ん, also before a vowel (${example("nna")}), so type
  ${example("nnna")} for ん + な. A single \`n\` before a consonant also gives ん (${example("nka")}),
  before a vowel or y it starts the next kana (${example("na")}, ${example("nya")}), and at the very end it stays
  \`n\` until you type the next letter (${example("n")}).

${sections.join("\n\n")}
`;
}

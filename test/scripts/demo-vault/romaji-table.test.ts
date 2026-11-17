/** The generated "Romaji input table" note (scripts/demo-vault/romaji-table.ts). */

import { describe, expect, it } from "vitest";
import { kanaAssist } from "../../../src/core/romaji";
import { LAYOUT, MACOS_INPUTS, inputsByKana, romajiGaps, romajiTableNote } from "../../../scripts/demo-vault/romaji-table";

const CELL = /^\| (?:Base|Voiced|Semi-voiced|Yōon|Small|Extended) \| (\S+) \| (.+) \|$/;

function cells(text: string): Array<[string, string[]]> {
	return text
		.split("\n")
		.map((l) => CELL.exec(l))
		.filter((m): m is RegExpExecArray => m !== null)
		.map((m) => [m[1] ?? "", m[2] === "—" ? [] : (m[2] ?? "").split(", ").map((i) => i.replace(/`/g, ""))]);
}

describe("romajiTableNote", () => {
	it("is deterministic", () => {
		expect(romajiTableNote()).toBe(romajiTableNote());
	});

	it("has a table per row, in gojūon order, with every kana of the layout once", () => {
		const text = romajiTableNote();
		expect(text.match(/^## \S+ row$/gm)).toEqual(["## あ row", "## か row", "## さ row", "## た row", "## な row", "## は row", "## ま row", "## や row", "## ら row", "## わ row", "## ん row"]);
		expect(cells(text).map(([k]) => k)).toEqual(LAYOUT.flatMap((r) => r.groups.flatMap(([, kana]) => kana)));
	});

	it("lists only inputs that kanaAssist turns into exactly that kana", () => {
		const all = cells(romajiTableNote());
		expect(all.length).toBeGreaterThan(150);
		for (const [kana, inputs] of all) for (const input of inputs) expect(kanaAssist(input), `${input} → ${kana}`).toBe(kana);
	});

	it("shows every kana Manabi produces from the candidates; only ゐ and ゑ have no input", () => {
		const all = cells(romajiTableNote());
		expect(all.filter(([, inputs]) => inputs.length === 0).map(([k]) => k)).toEqual(["ゐ", "ゑ"]);
		const byKana = inputsByKana();
		for (const [kana, inputs] of all) expect(inputs).toEqual(byKana.get(kana) ?? []);
	});

	it("covers the basics: ka/ca, shi/si, tsu/tu, fu/hu, ん, small kana with x and l", () => {
		const table = new Map(cells(romajiTableNote()));
		expect(table.get("か")).toEqual(expect.arrayContaining(["ka", "ca"]));
		expect(table.get("し")).toEqual(expect.arrayContaining(["si", "shi"]));
		expect(table.get("つ")).toEqual(expect.arrayContaining(["tu", "tsu"]));
		expect(table.get("ふ")).toEqual(expect.arrayContaining(["fu", "hu"]));
		expect(table.get("ん")).toEqual(["n'", "nn", "xn"]);
		expect(table.get("ぁ")).toEqual(expect.arrayContaining(["la", "xa"]));
		expect(table.get("っ")).toEqual(expect.arrayContaining(["ltu", "xtu", "ltsu", "xtsu"]));
	});

	it("describes っ and ん as the mapping behaves", () => {
		const text = romajiTableNote();
		for (const [input, kana] of [["kka", "っか"], ["ccha", "っちゃ"], ["nn", "ん"], ["n'", "ん"], ["nna", "んあ"], ["nnna", "んな"], ["nka", "んか"], ["n", "n"], ["KA", "カ"]]) {
			expect(kanaAssist(input ?? "")).toBe(kana);
			expect(text).toContain(`\`${input}\` → ${kana}`);
		}
	});
});

describe("romajiGaps", () => {
	it("lists the macOS inputs Manabi turns into something else", () => {
		expect(romajiGaps().map((g) => g.input)).toEqual(["wyi", "wye", "hwa", "hwi", "hwe", "hwo", "dzu"]);
		for (const g of romajiGaps()) expect(g.manabi).toBe(kanaAssist(g.input));
		expect(MACOS_INPUTS.length).toBeGreaterThan(80);
	});
});

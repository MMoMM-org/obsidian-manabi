/** Contributed-alias collection and merge (PRD Feature 10, SDD Data Storage Changes). */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { contributedAliases, mergeAliases } from "../../src/core/aliases";

const NFD_GA = "\u304B\u3099"; // か + combining dakuten
const NFC_GA = "が";

describe("contributedAliases", () => {
	it("contributes the reading when it differs from the title", () => {
		expect(contributedAliases("食べる", ["たべる"])).toEqual(["たべる"]);
	});

	it.each([
		["equal", "たべる", "たべる"],
		["equal after NFC", NFC_GA, NFD_GA],
		["equal after trimming", "たべる", "  たべる "],
		["equal to the trimmed title", " たべる ", "たべる"],
	])("skips a value %s to the title", (_label, title, reading) => {
		expect(contributedAliases(title, [reading])).toEqual([]);
	});

	it("flattens lists in the given order and keeps scalars", () => {
		expect(contributedAliases("食べる", ["たべる", ["食べます", "食べました"], "食べて"])).toEqual([
			"たべる",
			"食べます",
			"食べました",
			"食べて",
		]);
	});

	it.each([
		["undefined", undefined],
		["an empty string", ""],
		["whitespace", "  "],
		["a number", 3],
		["a boolean", true],
		["an empty list", []],
	])("ignores %s", (_label, value) => {
		expect(contributedAliases("食べる", [value, "たべる"])).toEqual(["たべる"]);
	});

	it("drops blank entries inside lists", () => {
		expect(contributedAliases("食べる", [["", " ", "食べた"]])).toEqual(["食べた"]);
	});

	it("returns trimmed NFC values, deduplicated by first occurrence", () => {
		expect(contributedAliases("学校", [` ${NFD_GA}っこう `, ["がっこう", "学校です"]])).toEqual([
			"がっこう",
			"学校です",
		]);
	});
});

describe("mergeAliases (AC-10.8)", () => {
	it("AC-10.8 applies (aliases − old contributed) ∪ new contributed", () => {
		expect(mergeAliases(["hand", "食べます"], ["食べます"], ["食べました"])).toEqual(["hand", "食べました"]);
	});

	it("keeps hand-written aliases in place", () => {
		expect(mergeAliases(["a", "old", "b"], ["old"], ["new"])).toEqual(["a", "b", "new"]);
	});

	it("keeps a value contributed before and after at its position", () => {
		expect(mergeAliases(["たべる", "hand", "食べます"], ["たべる", "食べます"], ["たべる", "食べて"])).toEqual([
			"たべる",
			"hand",
			"食べて",
		]);
	});

	it("appends new contributions in their order", () => {
		expect(mergeAliases([], [], ["c", "a", "b"])).toEqual(["c", "a", "b"]);
	});

	it("removes old contributions compared by NFC", () => {
		expect(mergeAliases([NFD_GA], [NFC_GA], [])).toEqual([]);
	});

	it("deduplicates by NFC and writes NFC", () => {
		expect(mergeAliases([NFD_GA, NFC_GA, "x"], [], [NFD_GA, "x", "y"])).toEqual([NFC_GA, "x", "y"]);
	});

	it("returns a new list and leaves the input untouched", () => {
		const current = ["a"];
		const result = mergeAliases(current, [], ["b"]);
		expect(current).toEqual(["a"]);
		expect(result).not.toBe(current);
	});

	const alias = fc.constantFrom("a", "b", "c", "d", "e", NFD_GA, NFC_GA, "たべる", "食べる");
	const list = fc.array(alias, { maxLength: 8 });
	const key = (s: string): string => s.normalize("NFC");

	it("property: result has no NFC duplicates", () => {
		fc.assert(
			fc.property(list, list, list, (current, oldC, newC) => {
				const keys = mergeAliases(current, oldC, newC).map(key);
				expect(new Set(keys).size).toBe(keys.length);
			}),
			{ numRuns: 100 },
		);
	});

	it("property: result equals the set formula by NFC key", () => {
		fc.assert(
			fc.property(list, list, list, (current, oldC, newC) => {
				const oldKeys = new Set(oldC.map(key));
				const expected = new Set([...current.map(key).filter((k) => !oldKeys.has(k)), ...newC.map(key)]);
				expect(new Set(mergeAliases(current, oldC, newC))).toEqual(expected);
			}),
			{ numRuns: 100 },
		);
	});

	it("property: merging the same contributions again changes nothing", () => {
		fc.assert(
			fc.property(list, list, list, (current, oldC, newC) => {
				const once = mergeAliases(current, oldC, newC);
				expect(mergeAliases(once, newC, newC)).toEqual(once);
			}),
			{ numRuns: 100 },
		);
	});
});

/** Line diff for "View differences" (PRD AC-16.3). */

import { describe, expect, it } from "vitest";
import { lineDiff } from "../../../src/core/template/diff";
import type { DiffLine } from "../../../src/core/types";

const same = (text: string): DiffLine => ({ op: "same", text });
const add = (text: string): DiffLine => ({ op: "add", text });
const del = (text: string): DiffLine => ({ op: "del", text });

describe("lineDiff", () => {
	it.each<[string, string, string, DiffLine[]]>([
		["equal texts", "a\nb\n", "a\nb\n", [same("a"), same("b")]],
		["both empty", "", "", []],
		["added text", "", "a\nb", [add("a"), add("b")]],
		["removed text", "a\nb", "", [del("a"), del("b")]],
		["a changed line", "a\nb\nc", "a\nB\nc", [same("a"), del("b"), add("B"), same("c")]],
		["an insertion", "a\nc", "a\nb\nc", [same("a"), add("b"), same("c")]],
		["a deletion", "a\nb\nc", "a\nc", [same("a"), del("b"), same("c")]],
		["CRLF against LF", "a\r\nb\r\n", "a\nb\n", [same("a"), same("b")]],
		["an empty line", "a\n\nb", "a\nb", [same("a"), del(""), same("b")]],
		["a trailing newline only", "a", "a\n", [same("a")]],
		[
			"a longest common subsequence",
			"x\na\nb\nc\ny",
			"a\nz\nb\nc",
			[del("x"), same("a"), add("z"), same("b"), same("c"), del("y")],
		],
	])("diffs %s", (_, before, after, expected) => {
		expect(lineDiff(before, after)).toEqual(expected);
	});

	it("puts deletions before additions inside one change", () => {
		expect(lineDiff("a\nb\nc\nd", "a\nB\nC\nd")).toEqual([same("a"), del("b"), del("c"), add("B"), add("C"), same("d")]);
	});
});

/**
 * Wall-clock bound that survives CPU load: the dev container is throttled to
 * 2 CPUs per 100 ms period, so a busy run stalls for whole periods
 * (docs/ai/memory/troubleshooting.md). The bounded diff needs tens of ms.
 */
const LOAD_PROOF_MS = 2000;

const numbered = (n: number, prefix = "line"): string[] => Array.from({ length: n }, (_, i) => `${prefix} ${i}`);

describe("lineDiff on large files", () => {
	it("trims a long common prefix and suffix around a change", () => {
		const head = numbered(3000, "head");
		const tail = numbered(3000, "tail");
		const out = lineDiff([...head, "old", ...tail].join("\n"), [...head, "new", ...tail].join("\n"));
		expect(out).toEqual([...head.map(same), del("old"), add("new"), ...tail.map(same)]);
	});

	it("diffs a 50k-line file with a few edits exactly and quickly", () => {
		// Myers on the trimmed middle takes a few ms here. A quadratic middle needs
		// 50k x 50k = 2.5e9 steps: many seconds, or a table too large to allocate.
		const size = 50_000;
		const before = numbered(size);
		const after = [...before];
		after.splice(size - 10, 1, "edited");
		after.splice(size / 2, 0, "inserted");
		after.splice(10, 1);
		const started = performance.now();
		const out = lineDiff(before.join("\n"), after.join("\n"));
		expect(performance.now() - started).toBeLessThan(LOAD_PROOF_MS);
		const expected: DiffLine[] = [
			...before.slice(0, 10).map(same),
			del("line 10"),
			...before.slice(11, size / 2).map(same),
			add("inserted"),
			...before.slice(size / 2, size - 10).map(same),
			del(`line ${size - 10}`),
			add("edited"),
			...before.slice(size - 9).map(same),
		];
		expect(out).toEqual(expected);
	});

	it("falls back to delete-all then add-all when the edit work is too large", () => {
		const before = numbered(3000).flatMap((line) => [`old ${line}`, line]);
		const after = numbered(3000).flatMap((line) => [line, `new ${line}`]);
		const started = performance.now();
		const out = lineDiff(before.join("\n"), after.join("\n"));
		expect(performance.now() - started).toBeLessThan(LOAD_PROOF_MS);
		expect(out).toEqual([...before.map(del), ...after.map(add)]);
	});

	it("keeps the trimmed common lines around a coarse middle", () => {
		const middleA = numbered(3000).flatMap((line) => [`old ${line}`, line]);
		const middleB = numbered(3000).flatMap((line) => [line, `new ${line}`]);
		const out = lineDiff(["top", ...middleA, "end"].join("\n"), ["top", ...middleB, "end"].join("\n"));
		expect(out).toEqual([same("top"), ...middleA.map(del), ...middleB.map(add), same("end")]);
	});
});

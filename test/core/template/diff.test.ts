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
});

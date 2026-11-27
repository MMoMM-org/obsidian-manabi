/** Line helpers of the demo-vault build (scripts/demo-vault/markdown.ts): fences, callouts. */

import { describe, expect, it } from "vitest";
import { callouts, fenceEnd, fenceMask } from "../../../scripts/demo-vault/markdown";

describe("fenceMask", () => {
	it("marks fenced lines, also fences inside callouts", () => {
		const lines = ["a", "```js", "x", "```", "> ```dataviewjs", "> y", "> ```", "b"];
		expect(fenceMask(lines)).toEqual([false, true, true, true, true, true, true, false]);
	});

	it("runs an unclosed fence to the end", () => {
		expect(fenceMask(["```", "x"])).toEqual([true, true]);
	});
});

describe("fenceEnd", () => {
	it("finds the closing backtick or tilde fence, also inside callouts, else the last line", () => {
		expect(fenceEnd(["~~~dataview", "x", "~~~", "y"], 0)).toBe(2);
		expect(fenceEnd(["> ```js", "> x", "> ```", "y"], 0)).toBe(2);
		expect(fenceEnd(["```", "x", "y"], 0)).toBe(2);
	});
});

describe("callouts", () => {
	it("finds callouts with type, fold, title and their quoted lines", () => {
		const lines = ["text", "> [!bookref]- Referencing", "> body", ">", "after", "> [!tip] Hi"];
		expect(callouts(lines)).toEqual([
			{ start: 1, end: 3, type: "bookref", fold: "-", title: "Referencing", body: ["body", ""] },
			{ start: 5, end: 5, type: "tip", fold: "", title: "Hi", body: [] },
		]);
	});

	it("ignores callout syntax inside a fence", () => {
		expect(callouts(["```", "> [!tip] x", "```"])).toEqual([]);
	});
});

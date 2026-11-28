/** Line helpers of the demo-vault build (scripts/demo-vault/markdown.ts): fences, callouts. */

import { describe, expect, it } from "vitest";
import { callouts, fenceMask } from "../../../scripts/demo-vault/markdown";

describe("fenceMask", () => {
	it("marks fenced lines, also fences inside callouts", () => {
		const lines = ["a", "```js", "x", "```", "> ```dataviewjs", "> y", "> ```", "b"];
		expect(fenceMask(lines)).toEqual([false, true, true, true, true, true, true, false]);
	});

	it("closes a tilde fence with a tilde fence", () => {
		expect(fenceMask(["~~~dataview", "x", "~~~", "y"])).toEqual([true, true, true, false]);
	});

	it("runs an unclosed fence to the end", () => {
		expect(fenceMask(["```", "x"])).toEqual([true, true]);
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

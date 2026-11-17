/** Line helpers of the demo-vault build (scripts/demo-vault/markdown.ts): fences, level-2 sections, callouts. */

import { describe, expect, it } from "vitest";
import { callouts, fenceEnd, fenceMask, headingKey, joinSections, splitSections } from "../../../scripts/demo-vault/markdown";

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

describe("splitSections", () => {
	it("splits at level-2 headings outside fences, the lead first", () => {
		const sections = splitSections("lead\n## One\na\n```\n## not a heading\n```\n### Sub\n## Two\n");
		expect(sections).toEqual([
			{ heading: null, lines: ["lead"] },
			{ heading: "## One", lines: ["a", "```", "## not a heading", "```", "### Sub"] },
			{ heading: "## Two", lines: [""] },
		]);
	});

	it("keeps level-1 headings as content", () => {
		expect(splitSections("# Title\ntext")).toEqual([{ heading: null, lines: ["# Title", "text"] }]);
	});
});

describe("joinSections", () => {
	it("separates sections by one blank line and ends with a newline", () => {
		const text = joinSections([
			{ heading: null, lines: ["lead", "", ""] },
			{ heading: "## A", lines: [""] },
			{ heading: "## B", lines: ["", "b", ""] },
		]);
		expect(text).toBe("lead\n\n## A\n\n## B\n\nb\n");
	});

	it("leaves out an empty lead", () => {
		expect(joinSections([{ heading: null, lines: ["", ""] }, { heading: "## A", lines: ["a"] }])).toBe("## A\na\n");
	});
});

describe("headingKey", () => {
	it("is the lowercase heading text without the marks", () => {
		expect(headingKey("##  Example Sentences ")).toBe("example sentences");
		expect(headingKey(null)).toBe("");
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

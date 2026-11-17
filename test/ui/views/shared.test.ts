/**
 * Shared view building blocks (T5.4; SDD System-Wide Patterns: no HTML
 * parsing, links as `a.internal-link[data-href]`, lists capped at 100 rows).
 */

import { afterEach, describe, expect, it } from "vitest";
import { Component } from "../../__mocks__/obsidian";
import { makeObsidianEl } from "../../__mocks__/obsidian/dom";
import type { NoteSummary } from "../../../src/core/types";
import { LIST_CAP, ViewDataError, cappedList, listProp, noteLink, renderBlockError, textProp } from "../../../src/ui/views/shared";

function summary(path: string, props: Record<string, unknown> = {}): NoteSummary {
	const title = path.replace(/^.*\//, "").replace(/\.md$/, "");
	return { path, kind: "vocab", title, mtime: 0, handsoff: false, tags: [], aliases: [], props };
}

function scope(): Component {
	const c = new Component();
	c.load();
	return c;
}

afterEach(() => {
	document.body.empty();
});

describe("noteLink", () => {
	it("is an a.internal-link[data-href] built with createEl", () => {
		const el = makeObsidianEl("div");
		const a = noteLink(el, summary("Vocab/食べる.md"));
		expect(a.tagName).toBe("A");
		expect(a.classList.contains("internal-link")).toBe(true);
		expect(a.getAttribute("data-href")).toBe("Vocab/食べる");
		expect(a.getAttribute("href")).toBe("Vocab/食べる");
		expect(a.textContent).toBe("食べる");
	});

	it("renders hostile titles as text", () => {
		const el = makeObsidianEl("div");
		const title = `<img src=x onerror="alert(1)"><script>x</script>`;
		const a = noteLink(el, { path: "Vocab/hostile.md", title });
		expect(a.children).toHaveLength(0);
		expect(el.querySelector("img, script")).toBeNull();
		expect(a.textContent).toBe(`<img src=x onerror="alert(1)"><script>x</script>`);
	});
});

describe("cappedList", () => {
	const rows = (n: number) => Array.from({ length: n }, (_, i) => i);
	const render = (n: number) => {
		const el = makeObsidianEl("div");
		const owner = scope();
		cappedList(owner as never, el, rows(n), (li, i) => li.setText(`row ${i}`));
		return { el, owner, items: () => el.querySelectorAll("li").length, more: () => el.querySelector<HTMLButtonElement>("button.mnb-view-more") };
	};

	it("shows every row and no Show more up to the cap", () => {
		const list = render(LIST_CAP);
		expect(list.items()).toBe(100);
		expect(list.more()).toBeNull();
	});

	it("caps at 100 rows; each Show more reveals the next 100", () => {
		const list = render(250);
		expect(list.items()).toBe(100);
		expect(list.more()?.textContent).toBe("Show more");
		list.more()?.click();
		expect(list.items()).toBe(200);
		list.more()?.click();
		expect(list.items()).toBe(250);
		expect(list.more()).toBeNull();
	});

	it("removes the Show more listener on unload", () => {
		const list = render(101);
		const more = list.more();
		list.owner.unload();
		more?.click();
		expect(list.items()).toBe(100);
	});
});

describe("prop readers", () => {
	it("read text and numbers; blank is empty", () => {
		expect(textProp(summary("a.md", { reading: " たべる " }), "reading")).toBe("たべる");
		expect(textProp(summary("a.md", { chapter_no: 3 }), "chapter_no")).toBe("3");
		expect(textProp(summary("a.md"), "reading")).toBe("");
	});

	it("reject lists and objects with the property named", () => {
		expect(() => textProp(summary("a.md", { romaji: ["a"] }), "romaji")).toThrow(new ViewDataError("the property “romaji” has an invalid value (a list)"));
		expect(() => textProp(summary("a.md", { romaji: { a: 1 } }), "romaji")).toThrow("(an object)");
	});

	it("read variants from a list or a comma-separated text", () => {
		expect(listProp(summary("a.md", { forms_te: ["食べて", "食べてる"] }), "forms_te")).toBe("食べて, 食べてる");
		expect(listProp(summary("a.md", { forms_te: "食べて" }), "forms_te")).toBe("食べて");
		expect(() => listProp(summary("a.md", { forms_te: [1, { a: 1 }] }), "forms_te")).toThrow(ViewDataError);
	});
});

describe("renderBlockError", () => {
	it("names the reason of a data error", () => {
		const el = makeObsidianEl("div");
		renderBlockError(el, new ViewDataError("the property “x” is empty"));
		expect(el.textContent).toBe("This view could not be shown: the property “x” is empty. Edit the note to fix it.");
	});

	it("shows an unexpected error's message", () => {
		const el = makeObsidianEl("div");
		renderBlockError(el, new Error("boom"));
		expect(el.querySelector(".mnb-view-error")?.textContent).toBe("This view could not be shown: boom.");
	});
});

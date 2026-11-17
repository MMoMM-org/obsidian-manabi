/** Obsidian DOM helpers on fragments and elements (mock `__mocks__/obsidian/dom.ts`). */

import { describe, expect, it } from "vitest";

describe("createFragment helpers", () => {
	it("builds text and child elements on the fragment", () => {
		const fragment = createFragment((f) => {
			f.appendText("Lead ");
			f.createEl("button", { text: "Act", cls: "mod-cta" });
			f.createDiv({ text: "block" });
			f.createSpan({ text: "inline" });
		});
		expect(fragment.textContent).toBe("Lead Actblockinline");
		const children = Array.from(fragment.children);
		expect(children.map((c) => c.tagName)).toEqual(["BUTTON", "DIV", "SPAN"]);
		expect(children[0]?.className).toBe("mod-cta");
		expect(fragment.childNodes[0]?.nodeType).toBe(Node.TEXT_NODE);
	});
});

describe("HTMLElement.appendText", () => {
	it("appends a text node after existing content", () => {
		const el = activeDocument.createElement("div");
		el.createSpan({ text: "a" });
		el.appendText("b");
		expect(el.textContent).toBe("ab");
		expect(el.lastChild?.nodeType).toBe(Node.TEXT_NODE);
	});
});

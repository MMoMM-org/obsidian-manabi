/**
 * Self-test of the minimal form harness: a mounted container with query
 * helpers, plain typing and IME typing (FormView arrives later).
 */

import { afterEach, describe, expect, it } from "vitest";
import { type FormHarness, mountForm } from "./formHarness";

let harness: FormHarness | undefined;

afterEach(() => {
	harness?.unmount();
	harness = undefined;
});

function mountWithInput(): { h: FormHarness; input: HTMLInputElement } {
	const h = mountForm();
	harness = h;
	const label = h.container.createEl("label", { text: "Reading", attr: { for: "reading" } });
	const input = h.container.createEl("input", { attr: { id: "reading" } }) as HTMLInputElement;
	h.container.createEl("button", { text: "Create" });
	expect(label).toBeDefined();
	return { h, input };
}

describe("mountForm", () => {
	it("mounts an Obsidian-augmented container in the document", () => {
		const h = mountForm();
		harness = h;

		expect(document.body.contains(h.container)).toBe(true);
		expect(typeof h.container.createDiv).toBe("function");
	});

	it("unmount removes the container", () => {
		const h = mountForm();

		h.unmount();

		expect(document.body.contains(h.container)).toBe(false);
	});
});

describe("query helpers", () => {
	it("finds elements by selector, text and label", () => {
		const { h, input } = mountWithInput();

		expect(h.query("input")).toBe(input);
		expect(h.queryAll("button")).toHaveLength(1);
		expect(h.getByText("Create").tagName).toBe("BUTTON");
		expect(h.getByLabel("Reading")).toBe(input);
		expect(() => h.getByText("Missing")).toThrow(/Missing/);
	});
});

describe("typing", () => {
	it("type fires one input event per character", () => {
		const { h, input } = mountWithInput();
		const values: string[] = [];
		input.addEventListener("input", () => values.push(input.value));

		h.type(input, "abc");

		expect(values).toEqual(["a", "ab", "abc"]);
	});

	it("typeIme composes the text with the platform's event sequence", () => {
		const { h, input } = mountWithInput();
		const types: string[] = [];
		for (const type of ["compositionstart", "compositionend", "keydown"]) input.addEventListener(type, () => types.push(type));

		h.typeIme(input, "たべる", "ios");

		expect(input.value).toBe("たべる");
		expect(types.indexOf("compositionend")).toBeLessThan(types.lastIndexOf("keydown"));
	});

	it("press dispatches a keydown with modifiers, click dispatches a click", () => {
		const { h, input } = mountWithInput();
		const keys: string[] = [];
		let clicks = 0;
		input.addEventListener("keydown", (e) => keys.push(`${e.key}:${e.ctrlKey}`));
		h.getByText("Create").addEventListener("click", () => clicks++);

		h.press(input, "Enter", { ctrlKey: true });
		h.click(h.getByText("Create"));

		expect(keys).toEqual(["Enter:true"]);
		expect(clicks).toBe(1);
	});
});

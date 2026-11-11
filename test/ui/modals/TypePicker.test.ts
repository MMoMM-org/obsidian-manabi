/** Type picker (mockups/index.html: Dialogs → Type picker; T5.2). */

import { afterEach, describe, expect, it } from "vitest";
import { makeApp } from "../../helpers/makeApp";
import { defaultData } from "../../../src/core/settings";
import type { KindId } from "../../../src/core/types";
import { TypePicker } from "../../../src/ui/modals/TypePicker";
import { modal, settle, typeInto } from "./harness";

afterEach(() => {
	document.body.empty();
});

function open(preselect?: KindId) {
	const chosen: KindId[] = [];
	const picker = new TypePicker(makeApp() as never, { settings: defaultData().settings, preselect, onChoose: (k) => chosen.push(k) });
	picker.open();
	const rows = () => Array.from(modal().querySelectorAll(".suggestion-item"), (el) => [el.querySelector(".mnb-picker-label")?.textContent, el.querySelector(".mnb-picker-hint")?.textContent]);
	return { picker, chosen, rows, input: modal().querySelector("input") as HTMLInputElement };
}

describe("TypePicker", () => {
	it("lists all eight kinds in schema order with label and hint", async () => {
		const { rows } = open();
		await settle();
		expect(rows()).toEqual([
			["Vocab", "語彙 · a word"],
			["Kanji", "漢字 · one character"],
			["Grammar", "文法"],
			["Collection", "語彙集 · themed list"],
			["Note", "personal note"],
			["Book", "textbook"],
			["Chapter", "of a book"],
			["Exercise", "of a chapter"],
		]);
		expect(modal().querySelector(".modal-title")?.textContent).toBe("New note");
		expect(modal().querySelector("input")?.placeholder).toBe("Type to filter…");
	});

	it("filters by label or hint", async () => {
		const { rows, input } = open();
		typeInto(input, "chap");
		await settle();
		expect(rows().map((r) => r[0])).toEqual(["Chapter", "Exercise"]);
		typeInto(input, "漢字");
		await settle();
		expect(rows().map((r) => r[0])).toEqual(["Kanji"]);
	});

	it("puts the pre-selected kind first, the rest in schema order", async () => {
		const { rows } = open("chapter");
		await settle();
		expect(rows().map((r) => r[0])).toEqual(["Chapter", "Vocab", "Kanji", "Grammar", "Collection", "Note", "Book", "Exercise"]);
	});

	it("choosing a row reports the kind and closes", async () => {
		const { picker, chosen } = open("book");
		await settle();
		await (picker as unknown as { _choose(i: number): Promise<void> })._choose(0);
		expect(chosen).toEqual(["book"]);
		expect(document.querySelector(".modal-container")).toBeNull();
	});
});

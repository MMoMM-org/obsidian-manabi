/** "Insert placeholder" picker (T5.3; PRD Feature 21). */

import { afterEach, describe, expect, it } from "vitest";
import { makeApp } from "../../helpers/makeApp";
import { placeholdersFor } from "../../../src/services/TemplateCatalogue";
import { PlaceholderPicker } from "../../../src/ui/modals/PlaceholderPicker";
import { modal, settle, typeInto } from "./harness";

afterEach(() => {
	document.body.empty();
});

function open() {
	const chosen: string[] = [];
	const picker = new PlaceholderPicker(makeApp() as never, { placeholders: placeholdersFor("kanji"), onChoose: (t) => chosen.push(t) });
	picker.open();
	const names = () => Array.from(modal().querySelectorAll(".suggestion-item .mnb-placeholder-name"), (el) => el.textContent);
	return { picker, chosen, names, input: modal().querySelector("input") as HTMLInputElement };
}

describe("PlaceholderPicker", () => {
	it("lists the template's placeholders as {{name}}", async () => {
		const { names } = open();
		await settle();
		expect(names()).toEqual(placeholdersFor("kanji").map((p) => `{{${p.name}}}`));
	});

	it("filters by name or description", async () => {
		const { names, input } = open();
		typeInto(input, "stroke");
		await settle();
		expect(names()).toEqual(["{{strokes}}"]);
		typeInto(input, "on'yomi");
		await settle();
		expect(names()).toEqual(["{{reading_rows}}"]);
	});

	it("choosing a row hands back the placeholder text and closes", async () => {
		const { picker, chosen } = open();
		await settle();
		await (picker as unknown as { _choose(i: number): Promise<void> })._choose(0);
		expect(chosen).toEqual(["{{title}}"]);
		expect(document.querySelector(".modal-container")).toBeNull();
	});
});

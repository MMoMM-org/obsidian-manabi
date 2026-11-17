/** Self-test of the mock's AbstractInputSuggest (inline suggestions under a text input). */

import { describe, expect, it } from "vitest";
import { AbstractInputSuggest, App } from "../__mocks__/obsidian";

class WordSuggest extends AbstractInputSuggest<string> {
	words = ["apple", "apricot", "banana"];
	getSuggestions(query: string): string[] {
		return this.words.filter((w) => w.startsWith(query));
	}
	renderSuggestion(value: string, el: HTMLElement): void {
		el.setText(value.toUpperCase());
	}
}

function mount(): { input: HTMLInputElement; suggest: WordSuggest } {
	const input = document.createElement("input");
	document.body.appendChild(input);
	return { input, suggest: new WordSuggest(new App(), input) };
}

function type(input: HTMLInputElement, value: string): void {
	input.value = value;
	input.dispatchEvent(new Event("input"));
}

describe("AbstractInputSuggest", () => {
	it("renders suggestions for the typed text", async () => {
		const { input, suggest } = mount();

		type(input, "ap");
		await suggest._settled();

		expect(suggest._rendered()).toEqual(["APPLE", "APRICOT"]);
	});

	it("stays closed on focus until the user types", async () => {
		const { suggest } = mount();
		await suggest._settled();
		expect(suggest._rendered()).toEqual([]);
	});

	it("choosing a suggestion calls the onSelect callback and closes", async () => {
		const { input, suggest } = mount();
		const chosen: string[] = [];
		suggest.onSelect((value) => chosen.push(value));
		type(input, "b");

		await suggest._choose(0);

		expect(chosen).toEqual(["banana"]);
		expect(suggest._rendered()).toEqual([]);
	});

	it("setValue and getValue use the input element", () => {
		const { input, suggest } = mount();
		suggest.setValue("kiwi");
		expect(input.value).toBe("kiwi");
		expect(suggest.getValue()).toBe("kiwi");
	});

	it("throws when choosing a suggestion that is not shown", async () => {
		const { input, suggest } = mount();
		type(input, "zzz");
		await expect(suggest._choose(0)).rejects.toThrow("No suggestion at index 0");
	});
});

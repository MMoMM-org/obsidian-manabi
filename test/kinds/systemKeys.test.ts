/** System keys a kind derives from its own values (AC-15.5 groundwork, shared by TemplateStore and NoteCreator). */

import { describe, expect, it } from "vitest";
import { defaultData } from "../../src/core/settings";
import type { FieldDef } from "../../src/core/types";
import { kanjiKind } from "../../src/kinds/kanji";
import { kindSystemKeys, propertyValue } from "../../src/kinds/systemKeys";
import { vocabKind } from "../../src/kinds/vocab";

const settings = defaultData().settings;
const multi: FieldDef = { id: "m", label: "M", type: "multi", modes: ["create"], group: "main" };
const text: FieldDef = { id: "t", label: "T", type: "text", modes: ["create"], group: "main" };

describe("propertyValue", () => {
	it("drops empty values", () => {
		expect(propertyValue(text, "t", undefined)).toBeUndefined();
		expect(propertyValue(text, "t", "  ")).toBeUndefined();
		expect(propertyValue(multi, "kanji_form", " , ")).toBeUndefined();
	});

	it("keeps non-multi values as entered", () => {
		expect(propertyValue(text, "t", "x")).toBe("x");
		expect(propertyValue(text, "t", 3)).toBe(3);
	});

	it("splits multi values into a list; forms with one variant stay scalar", () => {
		expect(propertyValue(multi, "kanji_form", "食べる")).toEqual(["食べる"]);
		expect(propertyValue(multi, "forms_te", "食べて")).toBe("食べて");
		expect(propertyValue(multi, "forms_te", "食べて、喰べて")).toEqual(["食べて", "喰べて"]);
	});
});

describe("kindSystemKeys", () => {
	it("puts kind and field tags first, then set properties and contributed aliases", () => {
		const keys = kindSystemKeys(vocabKind(settings), { title: "食べる", type: "verb", reading: "たべる", add_flashcard: true, romaji: "" }, "manabi");
		expect(keys[0]).toEqual({ key: "tags", value: ["manabi/vocab/verb", "linker-include", "ankikaado"] });
		expect(keys).toContainEqual({ key: "reading", value: "たべる" });
		expect(keys).toContainEqual({ key: "aliases", value: ["たべる"] });
		expect(keys.map((k) => k.key)).not.toContain("romaji");
	});

	it("adds no aliases key when nothing is contributed", () => {
		const keys = kindSystemKeys(kanjiKind(settings), { title: "食" }, "manabi");
		expect(keys.map((k) => k.key)).toEqual(["tags"]);
	});
});

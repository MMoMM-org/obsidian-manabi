/** System keys a kind derives from its own values (AC-15.5 groundwork, shared by TemplateStore and NoteCreator). */

import { describe, expect, it } from "vitest";
import { defaultData } from "../../src/core/settings";
import type { FieldDef } from "../../src/core/types";
import { kanjiKind } from "../../src/kinds/kanji";
import { chapterKind } from "../../src/kinds/chapter";
import { chapterContext } from "./fixtures";
import { cardLine, contextSystemKeys, definedValues, isAutoKey, kindSystemKeys, propertyValue, reviewSystemKeys, typedValue } from "../../src/kinds/systemKeys";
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
		const keys = kindSystemKeys(vocabKind(settings), { title: "食べる", type: "verb", reading: "たべる", add_flashcard: true, description: "to eat", romaji: "" }, "manabi");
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

describe("typedValue", () => {
	it("turns whole-number text of a number-ruled property into a number", () => {
		expect(typedValue("next_chapter", " 3 ")).toBe(3);
		expect(typedValue("chapter_no", "0")).toBe(0);
		expect(typedValue("strokes", "12")).toBe(12);
	});

	it("leaves other properties, non-numbers and non-text alone", () => {
		expect(typedValue("title", "3")).toBe("3");
		expect(typedValue("strokes", "1.5")).toBe("1.5");
		expect(typedValue("strokes", ["1"])).toEqual(["1"]);
	});
});

describe("definedValues", () => {
	it("drops undefined values and types number-ruled text", () => {
		expect(definedValues({ title: "x", reading: undefined, next_chapter: "1" })).toEqual({ title: "x", next_chapter: 1 });
	});
});

describe("isAutoKey", () => {
	it("matches exact names and `x*` prefixes", () => {
		const keys = ["book", "banner*"];
		expect(isAutoKey(keys, "book")).toBe(true);
		expect(isAutoKey(keys, "banner_x")).toBe(true);
		expect(isAutoKey(keys, "reading_rows")).toBe(false);
		expect(isAutoKey(keys, "boo")).toBe(false);
	});
});

describe("contextSystemKeys", () => {
	it("adds context tags, created, auto-key computed values and banners in that order", () => {
		const kind = chapterKind(settings);
		const ctx = { ...chapterContext(), kind: "book" as const, chapterCode: undefined, props: { banner: "b.png", other: 1 } };
		const keys = contextSystemKeys(kind, {
			computed: { chapter_no: 1, reading_rows: "| x |" },
			context: ctx,
			settings,
			created: "2026-11-11",
			autoKeys: ["chapter_no"],
		});
		expect(keys).toEqual([
			{ key: "tags", value: [] },
			{ key: "created", value: "2026-11-11" },
			{ key: "chapter_no", value: 1 },
			{ key: "banner", value: "b.png" },
		]);
	});

	it("gives an inheriting kind its context tags", () => {
		const keys = contextSystemKeys(vocabKind(settings), { computed: {}, context: chapterContext(), settings, created: "2026-11-11", autoKeys: [] });
		expect(keys[0]).toEqual({ key: "tags", value: ["manabi/book/gensv1", "manabi/chapter/gensv1c01"] });
	});
});

describe("reviewSystemKeys", () => {
	const keys = [
		{ key: "tags", value: ["manabi/vocab/verb", "own"] },
		{ key: "created", value: "2026-01-01" },
		{ key: "tags", value: ["manabi/book/scsa1", "manabi/chapter/scsa1c01"] },
	];

	it("RV-1.1 derives one tags key from every tags key, under the review root", () => {
		expect(reviewSystemKeys(vocabKind(settings), keys, settings, "fukushuu")).toEqual([{ key: "tags", value: ["fukushuu/vocab/verb", "fukushuu/chapter/scsa1c01"] }]);
	});

	it("RV-1.3 writes nothing without a root, with reviews or the kind off, or for a kind not reviewed", () => {
		expect(reviewSystemKeys(vocabKind(settings), keys, settings, null)).toEqual([]);
		expect(reviewSystemKeys(vocabKind(settings), keys, { ...settings, reviews: { ...settings.reviews, enabled: false } }, "fukushuu")).toEqual([]);
		expect(reviewSystemKeys(vocabKind(settings), keys, { ...settings, reviews: { ...settings.reviews, kinds: { ...settings.reviews.kinds, vocab: false } } }, "fukushuu")).toEqual([]);
		expect(reviewSystemKeys(chapterKind(settings), keys, settings, "fukushuu")).toEqual([]);
		expect(reviewSystemKeys(vocabKind(settings), [{ key: "tags", value: ["own"] }], settings, "fukushuu")).toEqual([]);
	});
});

describe("cardLine", () => {
	const separators = { oneWay: "::", bothWays: ":::" };

	it("builds the kind's card with the given separators and the direction setting", () => {
		expect(cardLine(vocabKind(settings), { title: "食べる", description: "to eat" }, settings, separators)).toBe("食べる:::to eat");
		const one = { ...settings, flashcards: { ...settings.flashcards, direction: "one" as const } };
		expect(cardLine(vocabKind(one), { title: "食べる", description: "to eat" }, one, separators)).toBe("食べる::to eat");
	});

	it("is empty when the kind has no card", () => {
		expect(cardLine(chapterKind(settings), { title: "x" }, settings, separators)).toBe("");
		expect(cardLine(vocabKind(settings), { title: "食べる", add_flashcard: false }, settings, separators)).toBe("");
	});
});

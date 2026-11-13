/** Kanji kind (PRD Feature 4, AC-4.1, AC-4.2, AC-4.4, AC-9.1; SDD "Data Storage Changes", kanji row). */

import { describe, expect, it } from "vitest";
import { DEFAULT_SEPARATORS } from "../../src/core/flashcard";
import { createFormStore } from "../../src/core/form/store";
import { JLPT_LEVELS, LINKER_INCLUDE_TAG, PROP } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import type { FieldDef, FormState, Value } from "../../src/core/types";
import {
	FLASHCARD_FIELD,
	KUN_ROWS_FIELD,
	ON_ROWS_FIELD,
	READING_ROWS_PLACEHOLDER,
	READINGS_HELP_FIELD,
	kanjiCompanionRequest,
	kanjiKind,
	parseReadingRows,
} from "../../src/kinds/kanji";
import { TITLE_FIELD } from "../../src/kinds/shared";
import { cardLine } from "../../src/kinds/systemKeys";
import type { NoteKind } from "../../src/kinds/types";
import { chapterContext, emptyIndex, manualClock, portsFor, settingsWith, translatingPorts } from "./fixtures";

type Values = Record<string, Value | undefined>;

function storeOf(kind: NoteKind, settings: Settings, values: Values = {}) {
	const { schedule } = manualClock();
	return createFormStore({
		mode: "create",
		fields: kind.fields,
		settings,
		ports: portsFor(settings),
		index: emptyIndex,
		schedule,
		values,
	});
}

function fieldOf(kind: NoteKind, id: string): FieldDef {
	const f = kind.fields.find((x) => x.id === id);
	if (!f) throw new Error(`no field ${id}`);
	return f;
}

const english = settingsWith();
const german = settingsWith({ languages: { native: "de" } });
const emptyState: FormState = { mode: "create", values: {}, source: {}, context: null, facts: {} };

describe("kanjiKind identity", () => {
	it("is the kanji kind in the kanji folder, inheriting the context without banner copy", () => {
		const kind = kanjiKind(english);
		expect(kind.id).toBe("kanji");
		expect(kind.label).toBe("Kanji");
		expect(kind.icon).not.toBe("");
		expect(kind.folder.role).toBe("kanji");
		expect(kind.context).toEqual({ inherit: true });
	});

	it("keeps the same field ids for any settings", () => {
		const ids = (s: Settings) => kanjiKind(s).fields.map((f) => f.id);
		const off = settingsWith({ languages: { english: false }, flashcards: { enabled: false } });
		expect(ids(off)).toEqual(ids(german));
	});

	it("file name is the character as typed, trimmed", () => {
		expect(kanjiKind(english).filename({ [TITLE_FIELD]: " 食 " })).toBe("食");
		expect(kanjiKind(english).filename({})).toBe("");
	});
});

describe("AC-4.1 kanji field", () => {
	it("is labelled Kanji and required", () => {
		const store = storeOf(kanjiKind(english), english);
		expect(fieldOf(kanjiKind(english), TITLE_FIELD).label).toBe("Kanji");
		expect(store.errors()[TITLE_FIELD]?.message).toBe("Kanji is required");
	});

	it.each(["食べ", "たべ", "ab", "食食", "々", "a", "食 物"])("rejects %j with 'Enter exactly one kanji'", (input) => {
		const store = storeOf(kanjiKind(english), english);
		store.set(TITLE_FIELD, input);
		expect(store.errors()[TITLE_FIELD]).toEqual({ code: "not-one-kanji", message: "Enter exactly one kanji", severity: "error" });
		expect(store.canSubmit()).toBe(false);
	});

	it.each(["食", " 食 ", "𠮟"])("accepts %j", (input) => {
		const store = storeOf(kanjiKind(english), english);
		store.set(TITLE_FIELD, input);
		expect(store.errors()[TITLE_FIELD]).toBeUndefined();
		expect(store.canSubmit()).toBe(true);
	});
});

describe("AC-4.2 meanings and groups", () => {
	it("labels meanings 'Meaning (<language>)' in the main group, honouring language settings", () => {
		const kind = kanjiKind(german);
		expect(fieldOf(kind, PROP.meaningEn)).toMatchObject({ label: "Meaning (English)", group: "main" });
		expect(fieldOf(kind, PROP.meaningNative)).toMatchObject({ label: "Meaning (German)", group: "main" });
		const store = storeOf(kanjiKind(english), english);
		expect(store.flags(PROP.meaningNative).visible).toBe(false);
	});

	it("advanced group is strokes, JLPT and flashcard (+ preview), in that order", () => {
		const advanced = kanjiKind(english).fields.filter((f) => f.group === "advanced").map((f) => f.id);
		expect(advanced).toEqual([PROP.strokes, PROP.jlpt, FLASHCARD_FIELD, `${FLASHCARD_FIELD}_preview`]);
	});

	it("main fields follow the mockup order", () => {
		const shown = storeOf(kanjiKind(german), german);
		const main = kanjiKind(german)
			.fields.filter((f) => f.group === "main" && shown.flags(f.id).visible)
			.map((f) => f.id);
		expect(main).toEqual([TITLE_FIELD, PROP.meaningEn, PROP.meaningNative, READINGS_HELP_FIELD, ON_ROWS_FIELD, KUN_ROWS_FIELD]);
	});

	it("derives the hidden description from the preferred meaning", () => {
		const store = storeOf(kanjiKind(english), english);
		expect(store.flags(PROP.description).visible).toBe(false);
		store.set(PROP.meaningEn, "eat, food");
		expect(store.state().values[PROP.description]).toBe("eat, food");
	});

	it("explains when on'yomi and kun'yomi are used", () => {
		const help = fieldOf(kanjiKind(english), READINGS_HELP_FIELD);
		expect(help.type).toBe("readonly");
		if (help.type !== "readonly") return;
		const text = help.compute(emptyState, english);
		expect(text).toContain("On'yomi");
		expect(text).toContain("compound");
		expect(text).toContain("Kun'yomi");
		expect(text).toContain("okurigana");
	});

	it("strokes is optional and a whole number from 1 to 99", () => {
		const store = storeOf(kanjiKind(english), english, { [TITLE_FIELD]: "食" });
		expect(store.canSubmit()).toBe(true);
		for (const bad of ["0", "-1", "9.5", "nine", "100", "09"]) {
			store.set(PROP.strokes, bad);
			expect(store.errors()[PROP.strokes]?.message).toBe("Strokes must be a whole number from 1 to 99");
		}
		for (const good of ["1", "9", " 9 ", "99"]) {
			store.set(PROP.strokes, good);
			expect(store.errors()[PROP.strokes]).toBeUndefined();
		}
	});

	it("non-text kanji and strokes values are left to the required check", () => {
		const store = storeOf(kanjiKind(english), english, { [TITLE_FIELD]: ["食"], [PROP.strokes]: 9 });
		expect(store.errors()[TITLE_FIELD]).toBeUndefined();
		expect(store.errors()[PROP.strokes]).toBeUndefined();
	});

	it("JLPT is an optional segmented choice N5…N1 written to jlpt", () => {
		const jlpt = fieldOf(kanjiKind(english), PROP.jlpt);
		expect(jlpt.type).toBe("segmented");
		if (jlpt.type !== "segmented") return;
		expect(jlpt.options.map((o) => o.value)).toEqual([...JLPT_LEVELS]);
		expect(jlpt.out).toMatchObject({ property: PROP.jlpt, omitWhenEmpty: true });
		expect(jlpt.required).toBeUndefined();
	});

	it("strokes maps to the strokes property, omitted when empty", () => {
		expect(fieldOf(kanjiKind(english), PROP.strokes).out).toMatchObject({ property: PROP.strokes, omitWhenEmpty: true });
	});
});

describe("AC-4.2 reading rows", () => {
	it("parses one row per line: reading | example word | meaning, examples optional", () => {
		expect(parseReadingRows("ショク | 食事 しょくじ | meal\n\n  ジキ  \nた.べる | 食べる\n")).toEqual([
			{ reading: "ショク", example: "食事 しょくじ", meaning: "meal" },
			{ reading: "ジキ", example: "", meaning: "" },
			{ reading: "た.べる", example: "食べる", meaning: "" },
		]);
		expect(parseReadingRows(undefined)).toEqual([]);
		expect(parseReadingRows(["x"])).toEqual([]);
	});

	it("skips whitespace-only lines, so they are not rows without a reading", () => {
		expect(parseReadingRows("ショク\n   \n\t")).toHaveLength(1);
		const store = storeOf(kanjiKind(english), english, { [TITLE_FIELD]: "食" });
		store.set(ON_ROWS_FIELD, "ショク\n   ");
		expect(store.errors()[ON_ROWS_FIELD]).toBeUndefined();
	});

	it("keeps extra separators inside the meaning", () => {
		expect(parseReadingRows("ショク|食事|meal | food")[0]?.meaning).toBe("meal | food");
	});

	it("normalises to NFC", () => {
		expect(parseReadingRows("ショク".normalize("NFD"))[0]?.reading).toBe("ショク");
	});

	it("are reading-rows textareas in the main group, create mode only, with help", () => {
		for (const id of [ON_ROWS_FIELD, KUN_ROWS_FIELD]) {
			const f = fieldOf(kanjiKind(english), id);
			expect(f).toMatchObject({ type: "textarea", widget: "reading-rows", group: "main", modes: ["create"] });
			expect(f.help).toContain("reading | example word | meaning");
		}
		expect(fieldOf(kanjiKind(english), ON_ROWS_FIELD).label).toBe("On'yomi");
		expect(fieldOf(kanjiKind(english), KUN_ROWS_FIELD).label).toBe("Kun'yomi");
	});

	it.each([
		[ON_ROWS_FIELD, "ショク | 食事 | meal\nジキ"],
		[ON_ROWS_FIELD, "ｼｮｸ"],
		[ON_ROWS_FIELD, "コー"],
		[KUN_ROWS_FIELD, "た.べる | 食べる | to eat\nく.う"],
		[KUN_ROWS_FIELD, "-た"],
		[ON_ROWS_FIELD, ""],
	])("%s accepts %j", (id, text) => {
		const store = storeOf(kanjiKind(english), english, { [TITLE_FIELD]: "食" });
		store.set(id, text);
		expect(store.errors()[id]).toBeUndefined();
	});

	it.each([
		[ON_ROWS_FIELD, "しょく", "On'yomi readings are written in katakana: しょく"],
		[ON_ROWS_FIELD, "ショク\nshoku | x", "On'yomi readings are written in katakana: shoku"],
		[ON_ROWS_FIELD, "ー", "On'yomi readings are written in katakana: ー"],
		[KUN_ROWS_FIELD, "タベル", "Kun'yomi readings are written in hiragana: タベル"],
		[KUN_ROWS_FIELD, ".", "Kun'yomi readings are written in hiragana: ."],
		[KUN_ROWS_FIELD, "た.べる 食", "Kun'yomi readings are written in hiragana: た.べる 食"],
	])("%s rejects %j", (id, text, message) => {
		const store = storeOf(kanjiKind(english), english, { [TITLE_FIELD]: "食" });
		store.set(id, text);
		expect(store.errors()[id]).toEqual({ code: "reading-script", message, severity: "error" });
		expect(store.canSubmit()).toBe(false);
	});

	it("a row with an example but no reading is an error", () => {
		const store = storeOf(kanjiKind(english), english, { [TITLE_FIELD]: "食" });
		store.set(KUN_ROWS_FIELD, " | 食べる | to eat");
		expect(store.errors()[KUN_ROWS_FIELD]).toEqual({ code: "reading-missing", message: "Each row needs a reading", severity: "error" });
	});
});

describe("computed values", () => {
	const kind = kanjiKind(english);

	it("writes on/kun readings as lists and the reading_rows table rows, on before kun", () => {
		const out = kind.computed?.(
			{ [ON_ROWS_FIELD]: "ショク | 食事 しょくじ | meal\nジキ", [KUN_ROWS_FIELD]: "た.べる | 食べる | to eat" },
			null,
		);
		expect(out).toEqual({
			[PROP.onReadings]: ["ショク", "ジキ"],
			[PROP.kunReadings]: ["たべる"],
			[READING_ROWS_PLACEHOLDER]: "| ショク | 食事 しょくじ | meal |\n| ジキ |  |  |\n| た.べる | 食べる | to eat |",
		});
	});

	it("writes kun readings as plain hiragana, keeping the okurigana dot and affix dashes in the table", () => {
		const out = kind.computed?.({ [KUN_ROWS_FIELD]: "く.う\n-まみれ\nあ.げ-" }, null);
		expect(out?.[PROP.kunReadings]).toEqual(["くう", "まみれ", "あげ"]);
		expect(out?.[READING_ROWS_PLACEHOLDER]).toBe("| く.う |  |  |\n| -まみれ |  |  |\n| あ.げ- |  |  |");
	});

	it("escapes a pipe in a cell so a table row keeps three cells", () => {
		const out = kind.computed?.({ [ON_ROWS_FIELD]: "ショク | 食事 | eat | food" }, null);
		expect(out?.[READING_ROWS_PLACEHOLDER]).toBe("| ショク | 食事 | eat \\| food |");
	});

	it("is empty lists and an empty table without readings", () => {
		expect(kind.computed?.({}, null)).toEqual({ [PROP.onReadings]: [], [PROP.kunReadings]: [], [READING_ROWS_PLACEHOLDER]: "" });
	});

	it("writes strokes as a number when valid", () => {
		expect(kind.computed?.({ [PROP.strokes]: " 9 " }, null)?.[PROP.strokes]).toBe(9);
		expect(kind.computed?.({ [PROP.strokes]: "x" }, null)).not.toHaveProperty(PROP.strokes);
		expect(kind.computed?.({ [PROP.strokes]: "" }, null)).not.toHaveProperty(PROP.strokes);
	});

	it("the placeholder is named reading_rows", () => {
		expect(READING_ROWS_PLACEHOLDER).toBe("reading_rows");
	});
});

describe("duplicate key", () => {
	const kind = kanjiKind(english);

	it("is the character in the char space, among kanji notes", () => {
		expect(kind.duplicate({ [TITLE_FIELD]: " 食 " })).toEqual([{ space: "char", value: "食", kinds: ["kanji"] }]);
	});

	it.each([undefined, "", "食べ", ["食"]])("is none for %j", (title) => {
		expect(kind.duplicate({ [TITLE_FIELD]: title })).toEqual([]);
	});
});

describe("kind tags", () => {
	it("tags kanji + linker-include + the flashcard tag when the card line is written (kanji and meaning, AC-9.5)", () => {
		expect(kanjiKind(english).kindTags({ [TITLE_FIELD]: "食", [PROP.meaningEn]: "eat" }, "jp")).toEqual(["jp/kanji", LINKER_INCLUDE_TAG, "ankikaado"]);
		expect(kanjiKind(english).kindTags({ [TITLE_FIELD]: "食" }, "jp")).toEqual(["jp/kanji", LINKER_INCLUDE_TAG]);
		const padded = settingsWith({ flashcards: { tag: " karte " } });
		expect(kanjiKind(padded).kindTags({ [TITLE_FIELD]: "食", [PROP.meaningEn]: "eat" }, "jp")).toEqual(["jp/kanji", LINKER_INCLUDE_TAG, "karte"]);
	});

	it("drops the flashcard tag when flashcards are off or the card is unticked", () => {
		const off = settingsWith({ flashcards: { enabled: false } });
		expect(kanjiKind(off).kindTags({}, "manabi")).toEqual(["manabi/kanji", LINKER_INCLUDE_TAG]);
		expect(kanjiKind(english).kindTags({ [FLASHCARD_FIELD]: false }, "manabi")).toEqual(["manabi/kanji", LINKER_INCLUDE_TAG]);
	});
});

describe("AC-9.1 flashcard", () => {
	it("is a toggle ticked by default, shown only while flashcards are on", () => {
		const store = storeOf(kanjiKind(english), english);
		expect(fieldOf(kanjiKind(english), FLASHCARD_FIELD)).toMatchObject({ type: "toggle", label: "Add flashcard line" });
		expect(store.state().values[FLASHCARD_FIELD]).toBe(true);
		expect(store.flags(FLASHCARD_FIELD).visible).toBe(true);
		const off = settingsWith({ flashcards: { enabled: false } });
		expect(storeOf(kanjiKind(off), off).flags(FLASHCARD_FIELD).visible).toBe(false);
	});

	it("front is the kanji, back the preferred meaning", () => {
		const v = { [TITLE_FIELD]: " 食 ", [PROP.meaningEn]: "eat, food", [PROP.meaningNative]: "essen" };
		expect(kanjiKind(english).flashcard?.(v, english)).toEqual({ front: "食", back: "eat, food" });
		const preferNative = settingsWith({ languages: { native: "de", preferNativeDescription: true } });
		expect(kanjiKind(preferNative).flashcard?.(v, preferNative)).toEqual({ front: "食", back: "essen" });
	});

	it("falls back to the other meaning when the preferred one is empty", () => {
		const v = { [TITLE_FIELD]: "食", [PROP.meaningNative]: "essen" };
		expect(kanjiKind(german).flashcard?.(v, german)).toEqual({ front: "食", back: "essen" });
	});

	it("falls back to English when native is preferred but empty", () => {
		const preferNative = settingsWith({ languages: { native: "de", preferNativeDescription: true } });
		const v = { [TITLE_FIELD]: "食", [PROP.meaningEn]: "eat" };
		expect(kanjiKind(preferNative).flashcard?.(v, preferNative)).toEqual({ front: "食", back: "eat" });
	});

	it("uses whichever meaning exists when both languages are off", () => {
		const none = settingsWith({ languages: { english: false } });
		expect(kanjiKind(none).flashcard?.({ [TITLE_FIELD]: "食", [PROP.meaningNative]: "essen" }, none)).toEqual({ front: "食", back: "essen" });
		expect(kanjiKind(none).flashcard?.({ [TITLE_FIELD]: "食", [PROP.meaningEn]: "eat" }, none)).toEqual({ front: "食", back: "eat" });
	});

	it("is null when flashcards are off, the card is unticked, or there is no kanji; an empty meaning is an empty back (no line, AC-9.5)", () => {
		const v = { [TITLE_FIELD]: "食", [PROP.meaningEn]: "eat" };
		const off = settingsWith({ flashcards: { enabled: false } });
		expect(kanjiKind(off).flashcard?.(v, off)).toBeNull();
		expect(kanjiKind(english).flashcard?.({ ...v, [FLASHCARD_FIELD]: false }, english)).toBeNull();
		expect(kanjiKind(english).flashcard?.({ [PROP.meaningEn]: "eat" }, english)).toBeNull();
		expect(kanjiKind(english).flashcard?.({ [TITLE_FIELD]: "食", [PROP.meaningEn]: " " }, english)).toEqual({ front: "食", back: "" });
		expect(cardLine(kanjiKind(english), { [TITLE_FIELD]: "食", [PROP.meaningEn]: " " }, english, DEFAULT_SEPARATORS)).toBe("");
	});

	it("previews the card line with the direction separator, or a hint without meaning", () => {
		const store = storeOf(kanjiKind(english), english, { [TITLE_FIELD]: "食", [PROP.meaningEn]: "eat, food" });
		const preview = fieldOf(kanjiKind(english), `${FLASHCARD_FIELD}_preview`);
		expect(preview.type).toBe("readonly");
		if (preview.type !== "readonly") return;
		expect(preview.compute(store.state(), english)).toBe("食:=:eat, food");
		const oneWay = settingsWith({ flashcards: { direction: "one" } });
		expect(preview.compute(store.state(), oneWay)).toBe("食:::eat, food");
		expect(preview.compute(emptyState, english)).toBe("Enter the kanji and a meaning to preview the card; no line is written without a meaning");
		expect(store.flags(preview.id).visible).toBe(true);
		store.set(FLASHCARD_FIELD, false);
		expect(store.flags(preview.id).visible).toBe(false);
	});
});

describe("AC-4.4 kanjiCompanionRequest", () => {
	it("builds a kanji KindRequest with meanings from the Translate suggestion", () => {
		const ctx = chapterContext();
		expect(kanjiCompanionRequest(" 食 ", ctx, { en: " eat ", native: "essen" })).toEqual({
			kind: "kanji",
			values: { [TITLE_FIELD]: "食", [PROP.meaningEn]: "eat", [PROP.meaningNative]: "essen" },
			context: ctx,
			companions: [],
		});
	});

	it("leaves meanings empty without a suggestion", () => {
		const req = kanjiCompanionRequest("食", null);
		expect(req.values).toEqual({ [TITLE_FIELD]: "食", [PROP.meaningEn]: undefined, [PROP.meaningNative]: undefined });
		expect(kanjiCompanionRequest("食", null, { en: "", native: "  " }).values).toEqual(req.values);
		expect(req.context).toBeNull();
	});

	it("normalises the character to NFC", () => {
		expect(kanjiCompanionRequest("𠮟".normalize("NFD"), null).values[TITLE_FIELD]).toBe("𠮟");
	});

	it("rejects anything but one kanji (caller bug)", () => {
		expect(() => kanjiCompanionRequest("食べ", null)).toThrow("Kanji companion needs exactly one kanji: 食べ");
	});

	it("yields a card for the companion with the default flashcard choice", () => {
		const req = kanjiCompanionRequest("食", null, { en: "eat" });
		expect(kanjiKind(english).flashcard?.(req.values, english)).toEqual({ front: "食", back: "eat" });
	});
});

describe("kanji translation suggestions", () => {
	it("AC-8.1 suggests the English and native meaning of the character after typing pauses", async () => {
		const german = settingsWith({ languages: { native: "de" } });
		const ports = translatingPorts(german, { en: { 食: "eat" }, de: { 食: "essen" } });
		const clock = manualClock();
		const store = createFormStore({
			mode: "create",
			fields: kanjiKind(german).fields,
			settings: german,
			ports,
			index: emptyIndex,
			values: { [TITLE_FIELD]: "食" },
			schedule: clock.schedule,
		});
		clock.advance(400);
		await Promise.resolve();
		await Promise.resolve();
		expect(store.state().values[PROP.meaningEn]).toBe("eat");
		expect(store.state().values[PROP.meaningNative]).toBe("essen");
	});
});

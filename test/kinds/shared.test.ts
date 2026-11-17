/** Shared field factories honouring language and romaji settings (PRD AC-7.6, AC-8.5, Rule 3). */

import { describe, expect, it } from "vitest";
import { createFormStore } from "../../src/core/form/store";
import { PROP } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import type { Derivation, FieldDef, FormMode, Value } from "../../src/core/types";
import {
	PREVIEW_FIELD,
	TITLE_FIELD,
	descriptionField,
	descriptionSourceField,
	fieldAliases,
	meaningEnField,
	meaningNativeField,
	nativeLanguageName,
	romajiDerivation,
	nameDuplicate,
	nameKey,
	romajiField,
	splitVariants,
	titleField,
	textValue,
	titleOf,
	translationDerivation,
	TranslationUnavailable,
} from "../../src/kinds/shared";
import { emptyIndex, manualClock, portsFor, settingsWith, translatingPorts } from "./fixtures";

function storeOf(
	fields: FieldDef[],
	settings: Settings,
	opts: { mode?: FormMode; values?: Record<string, Value | undefined> } = {},
) {
	const { schedule, advance } = manualClock();
	const store = createFormStore({
		mode: opts.mode ?? "create",
		fields,
		settings,
		ports: portsFor(settings),
		index: emptyIndex,
		schedule,
		values: opts.values,
	});
	return { store, advance };
}

const english = settingsWith();
const german = settingsWith({ languages: { native: "de" } });

describe("titleField", () => {
	it("AC-2.4 is required, so an empty or blank title blocks Create", () => {
		const { store } = storeOf([titleField()], english);
		expect(store.flags(TITLE_FIELD).required).toBe(true);
		expect(store.errors()[TITLE_FIELD]?.message).toBe("Title is required");
		store.set(TITLE_FIELD, "   ");
		expect(store.canSubmit()).toBe(false);
		store.set(TITLE_FIELD, "あいさつ");
		expect(store.canSubmit()).toBe(true);
	});

	it("takes a kind-specific label and help", () => {
		const field = titleField({ label: "Word", help: "e.g. 食べる" });
		const { store } = storeOf([field], english);
		expect(field.help).toBe("e.g. 食べる");
		expect(store.errors()[TITLE_FIELD]?.message).toBe("Word is required");
	});

	it("is a main text field in both modes that maps to the title placeholder, not a property", () => {
		const field = titleField();
		expect(field).toMatchObject({ id: "title", type: "text", group: "main", modes: ["create", "edit"] });
		expect(field.out).toEqual({ placeholder: "title" });
	});
});

describe("meaning fields", () => {
	it("carries a derivation only while the field is shown", () => {
		const derive: Derivation = { deps: ["ja"], sync: () => "x" };
		expect(meaningEnField(english, { derive }).derive).toBe(derive);
		expect(meaningEnField(settingsWith({ languages: { english: false } }), { derive }).derive).toBeUndefined();
		expect(meaningNativeField(english, { derive }).derive).toBeUndefined();
	});

	it("AC-8.5 hides the English meaning when English is disabled", () => {
		const off = storeOf([meaningEnField(settingsWith({ languages: { english: false } }))], english).store;
		const on = storeOf([meaningEnField(english)], english).store;
		expect(off.flags(PROP.meaningEn).visible).toBe(false);
		expect(on.flags(PROP.meaningEn).visible).toBe(true);
	});

	it("AC-8.5 hides the native meaning when no native language is set", () => {
		const none = storeOf([meaningNativeField(english)], english).store;
		const de = storeOf([meaningNativeField(german)], german).store;
		expect(none.flags(PROP.meaningNative).visible).toBe(false);
		expect(de.flags(PROP.meaningNative).visible).toBe(true);
	});

	it("maps each meaning to its property and placeholder, omitted when empty", () => {
		expect(meaningEnField(english).out).toEqual({ property: PROP.meaningEn, placeholder: PROP.meaningEn, omitWhenEmpty: true });
		expect(meaningNativeField(german).out).toEqual({
			property: PROP.meaningNative,
			placeholder: PROP.meaningNative,
			omitWhenEmpty: true,
		});
	});

	it("labels the fields by language, optionally through a kind label", () => {
		expect(meaningEnField(english).label).toBe("English");
		expect(meaningNativeField(german).label).toBe("German");
		const meaning = (language: string) => `Meaning (${language})`;
		expect(meaningEnField(english, { label: meaning }).label).toBe("Meaning (English)");
		expect(meaningNativeField(german, { label: meaning }).label).toBe("Meaning (German)");
	});

	it("are optional text fields in the main group unless the kind says otherwise", () => {
		const field = meaningEnField(english);
		expect(field).toMatchObject({ id: PROP.meaningEn, type: "text", group: "main", modes: ["create", "edit"] });
		expect(field.required).toBeUndefined();
		expect(meaningNativeField(german, { group: "advanced" }).group).toBe("advanced");
	});
});

describe("nativeLanguageName", () => {
	it.each([
		["de", "German"],
		["ja", "Japanese"],
		["pt-BR", "Brazilian Portuguese"],
		["German", "German"],
		["Deutsch", "Deutsch"],
		["x", "x"],
		["", ""],
	])("names %j as %j", (code, name) => {
		expect(nativeLanguageName(code)).toBe(name);
	});
});

describe("descriptionSourceField (PRD Rule 3)", () => {
	it.each<[string, Partial<Settings["languages"]>, string | null]>([
		["English by default", { native: "de" }, PROP.meaningEn],
		["native when preferred", { native: "de", preferNativeDescription: true }, PROP.meaningNative],
		["native when English is disabled", { native: "de", english: false }, PROP.meaningNative],
		["English when native is preferred but none is set", { preferNativeDescription: true }, PROP.meaningEn],
		["nothing when no language is on", { english: false }, null],
	])("takes %s", (_label, languages, expected) => {
		expect(descriptionSourceField(settingsWith({ languages }))).toBe(expected);
	});
});

describe("descriptionField", () => {
	it("maps to the description property and placeholder in the main group by default", () => {
		const field = descriptionField(english);
		expect(field).toMatchObject({ id: PROP.description, label: "Description", type: "text", group: "main" });
		expect(field.out).toEqual({ property: PROP.description, placeholder: PROP.description });
		expect(field.derive).toBeUndefined();
		expect(descriptionField(english, { group: "advanced" }).group).toBe("advanced");
	});

	it("derives from the English meaning by default", () => {
		const s = settingsWith({ languages: { native: "de" } });
		const { store } = storeOf([meaningEnField(s), meaningNativeField(s), descriptionField(s, { fromMeaning: true })], s);
		store.set(PROP.meaningNative, "essen");
		store.set(PROP.meaningEn, "to eat");
		expect(store.state().values[PROP.description]).toBe("to eat");
		expect(store.state().source[PROP.description]).toBe("auto");
	});

	it("derives from the native meaning when preferred", () => {
		const s = settingsWith({ languages: { native: "de", preferNativeDescription: true } });
		const { store } = storeOf([meaningEnField(s), meaningNativeField(s), descriptionField(s, { fromMeaning: true })], s);
		store.set(PROP.meaningEn, "to eat");
		store.set(PROP.meaningNative, "essen");
		expect(store.state().values[PROP.description]).toBe("essen");
	});

	it("leaves the description empty while the source meaning is blank", () => {
		const { store } = storeOf([meaningEnField(english), descriptionField(english, { fromMeaning: true })], english);
		store.set(PROP.meaningEn, "  ");
		expect(store.state().values[PROP.description]).toBeUndefined();
	});

	it("never replaces a description the user typed", () => {
		const { store } = storeOf([meaningEnField(english), descriptionField(english, { fromMeaning: true })], english);
		store.set(PROP.description, "mine");
		store.set(PROP.meaningEn, "to eat");
		expect(store.state().values[PROP.description]).toBe("mine");
	});

	it("derives nothing when no meaning language is on", () => {
		const s = settingsWith({ languages: { english: false } });
		expect(descriptionField(s, { fromMeaning: true }).derive).toBeUndefined();
	});
});

describe("romajiField", () => {
	const upper: Derivation = {
		deps: ["reading"],
		sync: (s) => (typeof s.values.reading === "string" && s.values.reading !== "" ? s.values.reading.toUpperCase() : undefined),
	};
	const reading: FieldDef = { id: "reading", label: "Reading", modes: ["create", "edit"], group: "main", type: "text" };

	it("AC-7.6 hides the romaji field and generates no value when romaji is disabled", () => {
		const off = settingsWith({ romaji: { enabled: false } });
		const field = romajiField(off, { derive: upper });
		const { store, advance } = storeOf([reading, field], off);
		store.set("reading", "taberu");
		advance(10_000);
		expect(field.derive).toBeUndefined();
		expect(store.flags(PROP.romaji).visible).toBe(false);
		expect(store.state().values[PROP.romaji]).toBeUndefined();
	});

	it("shows the field and runs the derivation when romaji is enabled", () => {
		const { store } = storeOf([reading, romajiField(english, { derive: upper })], english);
		store.set("reading", "taberu");
		expect(store.flags(PROP.romaji).visible).toBe(true);
		expect(store.state().values[PROP.romaji]).toBe("TABERU");
	});

	it("AC-7.7 keeps showing an existing romaji value in edit mode while romaji is disabled", () => {
		const off = settingsWith({ romaji: { enabled: false } });
		const withValue = storeOf([romajiField(off)], off, { mode: "edit", values: { [PROP.romaji]: "taberu" } }).store;
		const empty = storeOf([romajiField(off)], off, { mode: "edit" }).store;
		const create = storeOf([romajiField(off)], off, { values: { [PROP.romaji]: "taberu" } }).store;
		expect(withValue.flags(PROP.romaji).visible).toBe(true);
		expect(empty.flags(PROP.romaji).visible).toBe(false);
		expect(create.flags(PROP.romaji).visible).toBe(false);
	});

	it("maps to the romaji property and placeholder, omitted when empty", () => {
		const field = romajiField(english);
		expect(field).toMatchObject({ id: PROP.romaji, label: "Romaji", type: "text", group: "main", modes: ["create", "edit"] });
		expect(field.out).toEqual({ property: PROP.romaji, placeholder: PROP.romaji, omitWhenEmpty: true });
		expect(field.derive).toBeUndefined();
		expect(romajiField(english, { group: "advanced" }).group).toBe("advanced");
	});
});

describe("romajiDerivation", () => {
	const text = (id: string): FieldDef => ({ id, label: id, modes: ["create", "edit"], group: "main", type: "text" });
	const vocabLike = (s: Settings) => [
		text("title"),
		text("reading"),
		romajiField(s, { derive: romajiDerivation({ from: ["reading", "title"] }) }),
	];

	it("depends on its source fields", () => {
		expect(romajiDerivation({ from: ["reading", "title"] }).deps).toEqual(["reading", "title"]);
	});

	it("AC-7.1 romanises the first non-blank source in order", () => {
		const { store } = storeOf(vocabLike(english), english);
		store.set("title", "ねこ");
		expect(store.state().values[PROP.romaji]).toBe("neko");
		store.set("reading", "  ");
		expect(store.state().values[PROP.romaji]).toBe("neko");
		store.set("reading", "とうきょう");
		expect(store.state().values[PROP.romaji]).toBe("toukyou");
		expect(store.state().source[PROP.romaji]).toBe("auto");
	});

	it("AC-7.2 follows the romaji style setting", () => {
		const macron = settingsWith({ romaji: { style: "macron" } });
		const { store } = storeOf(vocabLike(macron), macron);
		store.set("reading", "とうきょう");
		expect(store.state().values[PROP.romaji]).toBe("tōkyō");
	});

	it.each<[string, Record<string, Value | undefined>]>([
		["kanji", { title: "食べる", reading: undefined }],
		["empty", { title: "   ", reading: undefined }],
		["unsupported", { reading: "ゝ" }],
	])("leaves romaji empty without an error for a %s result", (_reason, input) => {
		const { store } = storeOf(vocabLike(english), english);
		store.set("reading", "たべる");
		expect(store.state().values[PROP.romaji]).toBe("taberu");
		for (const [id, v] of Object.entries(input)) store.set(id, v);
		expect(store.state().values[PROP.romaji]).toBeUndefined();
		expect(store.errors()[PROP.romaji]).toBeUndefined();
	});

	it("AC-7.4 writes particles as wa / e / o only in sentence mode", () => {
		const fields = (sentence: boolean) => [
			text("reading"),
			romajiField(english, { derive: romajiDerivation({ from: ["reading"], sentence }) }),
		];
		const sentence = storeOf(fields(true), english).store;
		const word = storeOf(fields(false), english).store;
		sentence.set("reading", "わたし は がくせい");
		word.set("reading", "わたし は がくせい");
		expect(sentence.state().values[PROP.romaji]).toBe("watashi wa gakusei");
		expect(word.state().values[PROP.romaji]).not.toBe("watashi wa gakusei");
	});

	it("ignores non-text source values", () => {
		const fields = [text("reading"), romajiField(english, { derive: romajiDerivation({ from: ["reading"] }) })];
		const { store } = storeOf(fields, english);
		store.set("reading", ["ねこ"]);
		expect(store.state().values[PROP.romaji]).toBeUndefined();
	});
});

describe("splitVariants", () => {
	it.each<[Value | undefined, string[]]>([
		[undefined, []],
		["", []],
		["食べよう", ["食べよう"]],
		["食べよう, 食べましょう", ["食べよう", "食べましょう"]],
		["食べよう、食べましょう，食べろ", ["食べよう", "食べましょう", "食べろ"]],
		[" a ,, b ,", ["a", "b"]],
		[["a, b", " c "], ["a", "b", "c"]],
		[true, []],
		[3, []],
	])("splits %j into %j", (input, expected) => {
		expect(splitVariants(input)).toEqual(expected);
	});
});

describe("fieldAliases", () => {
	const field = (id: string, type: "text" | "multi", alias?: boolean): FieldDef => ({
		id,
		label: id,
		modes: ["create", "edit"],
		group: "main",
		type,
		out: { property: id, placeholder: id, ...(alias === undefined ? {} : { alias }) },
	});
	const fields = [
		titleField(),
		field("reading", "text", true),
		field("forms", "multi", true),
		field("note", "text", false),
		field("plain", "text"),
	];

	it("AC-10.8 takes alias fields only, splits multi variants and drops the title and duplicates", () => {
		const aliases = fieldAliases(fields, {
			title: "食べる",
			reading: "たべる",
			forms: "食べて, たべる, 食べる",
			note: "x",
			plain: "y",
		});
		expect(aliases).toEqual(["たべる", "食べて"]);
	});

	it("does not split single-line alias fields and copes with a missing title", () => {
		expect(fieldAliases(fields, { reading: "a, b" })).toEqual(["a, b"]);
	});
});

describe("titleOf", () => {
	it("is the trimmed title", () => {
		expect(titleOf({ [TITLE_FIELD]: "  て形  " })).toBe("て形");
	});

	it("is empty for a missing or non-text title", () => {
		expect(titleOf({})).toBe("");
		expect(titleOf({ [TITLE_FIELD]: ["a"] })).toBe("");
	});
});

describe("nameDuplicate", () => {
	it("is one name key for the given kind", () => {
		expect(nameDuplicate({ [TITLE_FIELD]: " て形 " }, "grammar")).toEqual([{ space: "name", value: "て形", kinds: ["grammar"] }]);
	});

	it("is no key for a blank title", () => {
		expect(nameDuplicate({ [TITLE_FIELD]: "   " }, "note")).toEqual([]);
	});
});

describe("translationDerivation", () => {
	const german = settingsWith({ languages: { native: "de" } });
	const table = { en: { 食べる: "to eat" }, de: { 食べる: "essen" } };
	const state = (values: Record<string, Value | undefined>) => ({ mode: "create" as const, values, source: {}, context: null, facts: {} });

	it("AC-8.1 suggests the English and native translation of the source field", async () => {
		const ports = translatingPorts(german, table);
		const en = translationDerivation({ from: "ja", to: "english" });
		const de = translationDerivation({ from: "ja", to: "native" });
		await expect(en.async?.(state({ ja: "食べる" }), ports)).resolves.toBe("to eat");
		await expect(de.async?.(state({ ja: "食べる" }), ports)).resolves.toBe("essen");
		expect(ports.calls).toEqual([
			{ text: "食べる", to: "en" },
			{ text: "食べる", to: "de" },
		]);
	});

	it("depends on the source field and waits 400 ms", () => {
		const d = translationDerivation({ from: "ja", to: "english" });
		expect(d.deps).toEqual(["ja"]);
		expect(d.debounceMs).toBe(400);
	});

	it("AC-8.3 rejects when Translate fails or is missing, so the store flags the field failed and leaves it empty", async () => {
		const en = translationDerivation({ from: "ja", to: "english" });
		await expect(en.async?.(state({ ja: "未知" }), translatingPorts(german, table))).rejects.toThrow(TranslationUnavailable);
		await expect(en.async?.(state({ ja: "食べる" }), portsFor(german))).rejects.toThrow(TranslationUnavailable);
	});

	it("asks nothing for a blank source, a disabled translation or no native language", async () => {
		const ports = translatingPorts(german, table);
		const en = translationDerivation({ from: "ja", to: "english" });
		await expect(en.async?.(state({ ja: "  " }), ports)).resolves.toBeUndefined();
		const off = translatingPorts(settingsWith({ languages: { native: "de" }, translate: { english: false } }), table);
		await expect(en.async?.(state({ ja: "食べる" }), off)).resolves.toBeUndefined();
		const noNative = translatingPorts(settingsWith(), table);
		await expect(translationDerivation({ from: "ja", to: "native" }).async?.(state({ ja: "食べる" }), noNative)).resolves.toBeUndefined();
		expect([...ports.calls, ...off.calls, ...noNative.calls]).toEqual([]);
	});
});

describe("textValue", () => {
	it("is a string value trimmed", () => {
		expect(textValue("  食べる ")).toBe("食べる");
	});

	it("is empty for anything that is not a string", () => {
		expect(textValue(undefined)).toBe("");
		expect(textValue(["a"])).toBe("");
		expect(textValue(3)).toBe("");
	});
});

describe("nameKey", () => {
	it("is one name key for a non-blank name", () => {
		expect(nameKey("GenSV1C03 - Shopping", "chapter")).toEqual([{ space: "name", value: "GenSV1C03 - Shopping", kinds: ["chapter"] }]);
	});

	it("is no key for a blank name", () => {
		expect(nameKey("", "exercise")).toEqual([]);
		expect(nameKey("  ", "exercise")).toEqual([]);
	});
});

describe("shared field ids", () => {
	it("names the title and the preview field as drafts and templates expect", () => {
		expect(TITLE_FIELD).toBe("title");
		expect(PREVIEW_FIELD).toBe("preview");
	});
});

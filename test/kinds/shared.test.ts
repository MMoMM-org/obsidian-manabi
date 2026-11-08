/** Shared field factories honouring language and romaji settings (PRD AC-7.6, AC-8.5, Rule 3). */

import { describe, expect, it } from "vitest";
import { createFormStore } from "../../src/core/form/store";
import { PROP } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import type { Derivation, FieldDef, FormMode, Value } from "../../src/core/types";
import {
	TITLE_FIELD,
	descriptionField,
	descriptionSourceField,
	meaningEnField,
	meaningNativeField,
	nativeLanguageName,
	romajiField,
	titleField,
} from "../../src/kinds/shared";
import { emptyIndex, manualClock, portsFor, settingsWith } from "./fixtures";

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

/** Vocab kind through the form store (PRD Feature 3, Feature 11, Rules 1–7; SDD Data Storage Changes, vocab row). */

import { describe, expect, it } from "vitest";
import { buildCardLine } from "../../src/core/flashcard";
import { createFormStore } from "../../src/core/form/store";
import { createIndexStore } from "../../src/core/index/store";
import { LINKER_INCLUDE_TAG, PROP, VOCAB_TYPES, vocabTag } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import type { FieldDef, FormMode, FormState, IndexReader, Value, VocabType } from "../../src/core/types";
import { classifier, createRegistry } from "../../src/kinds/registry";
import { TITLE_FIELD, fieldAliases } from "../../src/kinds/shared";
import type { NoteKind } from "../../src/kinds/types";
import {
	ADJECTIVE_FORM_FIELDS,
	CARD_PREVIEW_FIELD,
	FLASHCARD_FIELD,
	KANJI_NOTE_FIELD_PREFIX,
	KEEP_FORMS_PROMPT,
	NO_CARD_YET,
	UNKNOWN_VERB_CLASS,
	VERB_FORM_FIELDS,
	VOCAB_TYPE_FIELD,
	vocabKind,
} from "../../src/kinds/vocab";
import { chapterContext, emptyIndex, manualClock, portsFor, settingsWith, translatingPorts } from "./fixtures";

type Values = Record<string, Value | undefined>;

const english = settingsWith();
const german = settingsWith({ languages: { native: "de" } });

/** A real index store holding kanji notes for `chars`. */
function kanjiIndex(chars: string[], settings: Settings = english): IndexReader {
	const index = createIndexStore({ classify: classifier(settings), propWhitelist: [] });
	for (const ch of chars) index.upsert({ path: `Kanji/${ch}.md`, mtime: 1, tags: [`${settings.tagRoot}/kanji`], frontmatter: {} });
	index.markReady();
	return index;
}

interface FormOptions {
	settings?: Settings;
	mode?: FormMode;
	values?: Values;
	index?: IndexReader;
	extra?: FieldDef[];
}

function form(opts: FormOptions = {}) {
	const settings = opts.settings ?? english;
	const kind = vocabKind(settings);
	const { schedule } = manualClock();
	const store = createFormStore({
		mode: opts.mode ?? "create",
		fields: [...kind.fields, ...(opts.extra ?? [])],
		settings,
		ports: portsFor(settings),
		index: opts.index ?? emptyIndex,
		context: chapterContext(),
		values: { [VOCAB_TYPE_FIELD]: "noun", ...opts.values },
		schedule,
	});
	return { kind, store, values: () => store.state().values };
}

function fieldOf(kind: NoteKind, id: string): FieldDef {
	const f = kind.fields.find((x) => x.id === id);
	if (!f) throw new Error(`no field ${id}`);
	return f;
}

function visibleIds(store: ReturnType<typeof form>["store"], ids: readonly string[]): string[] {
	return ids.filter((id) => store.flags(id).visible);
}

describe("vocab kind identity", () => {
	it("is the vocab kind, placed in the vocab folder, named by the title as typed, inheriting the context", () => {
		const kind = vocabKind(english);
		expect(kind).toMatchObject({ id: "vocab", label: "Vocab", folder: { role: "vocab" }, context: { inherit: true } });
		expect(kind.filename({ [TITLE_FIELD]: "食べる" })).toBe("食べる");
		expect(createRegistry({ vocab: vocabKind }).get("vocab", english)?.id).toBe("vocab");
	});

	it("keeps the same field ids for any settings", () => {
		const off = settingsWith({
			romaji: { enabled: false, kanaAssist: true },
			flashcards: { enabled: false },
			languages: { english: false, native: "de", preferNativeDescription: true },
		});
		expect(vocabKind(off).fields.map((f) => f.id)).toEqual(vocabKind(english).fields.map((f) => f.id));
	});

	it("Rule 7 checks duplicates by title against all vocab notes", () => {
		expect(vocabKind(english).duplicate({ [TITLE_FIELD]: " 食べる " })).toEqual([{ space: "name", value: "食べる", kinds: ["vocab"] }]);
		expect(vocabKind(english).duplicate({})).toEqual([]);
	});
});

describe("vocab type (AC-3.1)", () => {
	it("AC-3.1 offers Verb / Noun / Adjective / Adverb / Other, remembered as the last vocab type", () => {
		const field = fieldOf(vocabKind(english), VOCAB_TYPE_FIELD);
		expect(field).toMatchObject({ type: "segmented", remember: "lastVocabType", group: "main", modes: ["create", "edit"] });
		const options = field.type === "segmented" ? field.options : [];
		expect(options).toEqual([
			{ value: "verb", label: "Verb" },
			{ value: "noun", label: "Noun" },
			{ value: "adjective", label: "Adjective" },
			{ value: "adverb", label: "Adverb" },
			{ value: "other", label: "Other" },
		]);
	});

	it("AC-3.1 pre-selects the remembered type passed as prefill and requires a type", () => {
		const { store, values } = form({ values: { [VOCAB_TYPE_FIELD]: "adverb" } });
		expect(values()[VOCAB_TYPE_FIELD]).toBe("adverb");
		store.set(VOCAB_TYPE_FIELD, undefined);
		expect(store.errors()[VOCAB_TYPE_FIELD]?.message).toBe("Type is required");
	});

	it.each(VOCAB_TYPES)("AC-3.7 tags a %s note R/vocab/<type> plus linker-include", (type) => {
		expect(vocabKind(english).kindTags({ [VOCAB_TYPE_FIELD]: type }, "nihongo")).toEqual([vocabTag("nihongo", type), LINKER_INCLUDE_TAG]);
	});

	it("falls back to the other tag for a missing or unknown type", () => {
		const kind = vocabKind(english);
		expect(kind.kindTags({}, "manabi")[0]).toBe(vocabTag("manabi", "other"));
		expect(kind.kindTags({ [VOCAB_TYPE_FIELD]: "pronoun" }, "manabi")[0]).toBe(vocabTag("manabi", "other"));
	});
});

describe("vocab title and reading", () => {
	it("labels the title Word", () => {
		const { store } = form();
		expect(store.errors()[TITLE_FIELD]?.message).toBe("Word is required");
	});

	it("AC-3.2 shows a required reading when the title has kanji, and derives romaji from it", () => {
		const { store, values } = form();
		store.set(TITLE_FIELD, "食べる");
		expect(store.flags(PROP.reading)).toMatchObject({ visible: true, required: true });
		expect(store.errors()[PROP.reading]?.message).toBe("Reading is required");
		expect(store.canSubmit()).toBe(false);
		expect(values()[PROP.romaji]).toBeUndefined();
		store.set(PROP.reading, "たべる");
		expect(values()[PROP.romaji]).toBe("taberu");
		expect(store.canSubmit()).toBe(true);
	});

	it("AC-3.3 hides the reading for a kana title, sets reading = title and derives romaji from it", () => {
		const { store, values } = form();
		store.set(TITLE_FIELD, "コーヒー");
		expect(store.flags(PROP.reading)).toMatchObject({ visible: false, required: false, source: "auto" });
		expect(values()[PROP.reading]).toBe("コーヒー");
		expect(values()[PROP.romaji]).toBe("koohii");
		expect(store.canSubmit()).toBe(true);
	});

	it("clears an automatic reading when the title gains kanji but keeps a typed one", () => {
		const { store, values } = form();
		store.set(TITLE_FIELD, "ねこ");
		store.set(TITLE_FIELD, "猫");
		expect(values()[PROP.reading]).toBeUndefined();
		expect(values()[PROP.romaji]).toBeUndefined();
		store.set(PROP.reading, "ねこ");
		store.set(TITLE_FIELD, "ネコ");
		expect(values()[PROP.reading]).toBe("ねこ");
	});

	it("leaves the reading hidden and empty for a title that is neither kana-only nor kanji", () => {
		const { store, values } = form();
		store.set(TITLE_FIELD, "Tシャツ");
		expect(store.flags(PROP.reading).visible).toBe(false);
		expect(values()[PROP.reading]).toBeUndefined();
	});

	it("AC-11.1 shows the reading in edit mode for any title", () => {
		const { store } = form({ mode: "edit", values: { [TITLE_FIELD]: "ねこ", [PROP.reading]: "ねこ" } });
		expect(store.flags(PROP.reading).visible).toBe(true);
	});

	it("turns romaji typed into the reading into kana when kana assist is on", () => {
		const assist = settingsWith({ romaji: { kanaAssist: true } });
		const on = form({ settings: assist });
		const off = form();
		for (const f of [on, off]) f.store.set(TITLE_FIELD, "食べる");
		on.store.set(PROP.reading, "taberu");
		off.store.set(PROP.reading, "taberu");
		expect(on.values()[PROP.reading]).toBe("たべる");
		expect(on.values()[PROP.romaji]).toBe("taberu");
		expect(off.values()[PROP.reading]).toBe("taberu");
		expect(fieldOf(vocabKind(assist), PROP.reading).help).toContain("nn");
	});

	it("maps the reading to its property and contributes it as an alias", () => {
		expect(fieldOf(vocabKind(english), PROP.reading).out).toEqual({
			property: PROP.reading,
			placeholder: PROP.reading,
			alias: true,
			omitWhenEmpty: true,
		});
	});
});

describe("vocab romaji (Rule 1)", () => {
	it.each<[string, Values]>([
		["kanji", { [TITLE_FIELD]: "食べる" }],
		["empty", { [TITLE_FIELD]: "" }],
		["unsupported", { [TITLE_FIELD]: "食", [PROP.reading]: "ゝ" }],
	])("leaves romaji empty without an error for a %s romaji result", (_reason, input) => {
		const { store, values } = form();
		for (const [id, v] of Object.entries(input)) store.set(id, v);
		expect(values()[PROP.romaji]).toBeUndefined();
		expect(store.errors()[PROP.romaji]).toBeUndefined();
	});

	it("AC-7.5 never replaces a romaji the user typed", () => {
		const { store, values } = form();
		store.set(PROP.romaji, "mine");
		store.set(TITLE_FIELD, "ねこ");
		expect(values()[PROP.romaji]).toBe("mine");
	});

	it("AC-7.6 generates no romaji when romaji is disabled", () => {
		const { store, values } = form({ settings: settingsWith({ romaji: { enabled: false } }) });
		store.set(TITLE_FIELD, "ねこ");
		expect(values()[PROP.romaji]).toBeUndefined();
		expect(store.flags(PROP.romaji).visible).toBe(false);
	});
});

describe("vocab classes", () => {
	const verbClass = (kind: NoteKind) => fieldOf(kind, PROP.verbClass);

	it("AC-3.4 offers the verb classes as a dropdown (combobox without new text), Unknown last, only for verbs", () => {
		const field = verbClass(vocabKind(english));
		expect(field).toMatchObject({ type: "combobox", allowNew: false });
		if (field.type !== "combobox") throw new Error("not a combobox");
		const { store } = form();
		const options = field.suggest(store.state(), emptyIndex);
		expect(options.map((v) => [v, field.display?.(v, emptyIndex)])).toEqual([
			["godan", "Godan (u-verb)"],
			["ichidan", "Ichidan (ru-verb)"],
			["irregular", "Irregular (suru/kuru)"],
			[UNKNOWN_VERB_CLASS, "Unknown"],
		]);
		expect(store.flags(PROP.verbClass).visible).toBe(false);
		store.set(VOCAB_TYPE_FIELD, "verb");
		expect(store.flags(PROP.verbClass)).toMatchObject({ visible: true, required: false });
	});

	it("AC-3.4 defaults to Unknown, which omits the property", () => {
		const { store, values } = form({ values: { [VOCAB_TYPE_FIELD]: "verb" } });
		expect(values()[PROP.verbClass]).toBeUndefined();
		store.set(PROP.verbClass, UNKNOWN_VERB_CLASS);
		expect(store.flags(PROP.verbClass).source).toBe("empty");
		expect(verbClass(vocabKind(english)).out).toEqual({ property: PROP.verbClass, placeholder: PROP.verbClass, omitWhenEmpty: true });
	});

	it("AC-3.5 offers adjective class i / na only for adjectives", () => {
		const field = fieldOf(vocabKind(english), PROP.adjectiveClass);
		expect(field.type === "segmented" ? field.options.map((o) => o.value) : []).toEqual(["i", "na"]);
		expect(field.out).toEqual({ property: PROP.adjectiveClass, placeholder: PROP.adjectiveClass, omitWhenEmpty: true });
		const { store } = form({ values: { [VOCAB_TYPE_FIELD]: "verb" } });
		expect(store.flags(PROP.adjectiveClass).visible).toBe(false);
		store.set(VOCAB_TYPE_FIELD, "adjective");
		expect(store.flags(PROP.adjectiveClass).visible).toBe(true);
		expect(store.flags(PROP.verbClass).visible).toBe(false);
	});
});

describe("kanji companions (AC-3.6)", () => {
	function stateWith(values: Values, mode: FormMode = "create"): FormState {
		return { mode, values, source: {}, context: chapterContext(), facts: {} };
	}
	const dyn = (kind: NoteKind, s: FormState, ix: IndexReader) => kind.dynamicFields?.(s, ix) ?? [];

	it("AC-3.6 offers one unchecked toggle per kanji without a kanji note", () => {
		const kind = vocabKind(english);
		const ix = kanjiIndex(["物"]);
		const fields = dyn(kind, stateWith({ [TITLE_FIELD]: "食べ物を食べる" }), ix);
		expect(fields).toEqual([
			expect.objectContaining({ id: `${KANJI_NOTE_FIELD_PREFIX}食`, label: "Create kanji note 食", type: "toggle", modes: ["create"], group: "main" }),
		]);
		const { store } = form({ index: ix, extra: fields, values: { [TITLE_FIELD]: "食べ物" } });
		expect(store.state().values[`${KANJI_NOTE_FIELD_PREFIX}食`]).toBeUndefined();
		expect(fields[0]?.out).toBeUndefined();
	});

	it("offers none for a kana title, in edit mode, or while the index is building", () => {
		const kind = vocabKind(english);
		expect(dyn(kind, stateWith({ [TITLE_FIELD]: "たべる" }), kanjiIndex([]))).toEqual([]);
		expect(dyn(kind, stateWith({ [TITLE_FIELD]: "食べる" }, "edit"), kanjiIndex([]))).toEqual([]);
		expect(dyn(kind, stateWith({ [TITLE_FIELD]: "食べる" }), { ...kanjiIndex([]), state: "building" })).toEqual([]);
		expect(dyn(kind, stateWith({}), kanjiIndex([]))).toEqual([]);
	});

	it("AC-3.6 creates the ticked kanji as companions with the form's context", () => {
		const kind = vocabKind(english);
		const ix = kanjiIndex([]);
		const fields = dyn(kind, stateWith({ [TITLE_FIELD]: "食飲" }), ix);
		const { store } = form({ index: ix, extra: fields, values: { [TITLE_FIELD]: "食飲" } });
		store.set(`${KANJI_NOTE_FIELD_PREFIX}飲`, true);
		store.set(`${KANJI_NOTE_FIELD_PREFIX}食`, false);
		expect(kind.hooks?.companions?.(store.state(), ix)).toEqual([
			{ kind: "kanji", values: { [TITLE_FIELD]: "飲" }, context: chapterContext(), companions: [] },
		]);
	});

	it("skips ticked kanji that left the title or got a note meanwhile", () => {
		const kind = vocabKind(english);
		const ticked = { [`${KANJI_NOTE_FIELD_PREFIX}食`]: true, [`${KANJI_NOTE_FIELD_PREFIX}飲`]: true };
		expect(kind.hooks?.companions?.(stateWith({ [TITLE_FIELD]: "飲む", ...ticked }), kanjiIndex(["飲"]))).toEqual([]);
	});
});

describe("vocab meanings and description (Rule 3, AC-3.7)", () => {
	it("AC-3.7 derives the description from English by default", () => {
		const { store, values } = form({ settings: german });
		store.set(PROP.meaningNative, "essen");
		store.set(PROP.meaningEn, "to eat");
		expect(values()[PROP.description]).toBe("to eat");
	});

	it.each<[string, Partial<Settings["languages"]>]>([
		["native is preferred", { native: "de", preferNativeDescription: true }],
		["English is disabled", { native: "de", english: false }],
	])("AC-3.7 derives the description from the native meaning when %s", (_label, languages) => {
		const { store, values } = form({ settings: settingsWith({ languages }) });
		store.set(PROP.meaningEn, "to eat");
		store.set(PROP.meaningNative, "essen");
		expect(values()[PROP.description]).toBe("essen");
	});

	it("AC-3.7 maps every vocab field to the ADR-11 property names", () => {
		const properties = vocabKind(english).fields.flatMap((f) => (f.out?.property ? [f.out.property] : []));
		expect(properties).toEqual([
			PROP.reading,
			PROP.kanjiForm,
			PROP.romaji,
			PROP.meaningEn,
			PROP.meaningNative,
			PROP.verbClass,
			PROP.adjectiveClass,
			...VERB_FORM_FIELDS,
			...ADJECTIVE_FORM_FIELDS,
			PROP.description,
		]);
	});

	it("puts description, flashcard toggle and preview, and nothing else, in the advanced group", () => {
		const advanced = vocabKind(english).fields.filter((f) => f.group === "advanced").map((f) => f.id);
		expect(advanced).toEqual([PROP.description, FLASHCARD_FIELD, CARD_PREVIEW_FIELD]);
	});
});

describe("vocab flashcard (Rule 4)", () => {
	const filled = { [TITLE_FIELD]: "食べる", [PROP.description]: "essen" };

	it("AC-9.1 makes title the front and description the back, ticked by default", () => {
		const { kind, store, values } = form({ values: filled });
		expect(values()[FLASHCARD_FIELD]).toBe(true);
		expect(kind.flashcard?.(values(), english)).toEqual({ front: "食べる", back: "essen" });
		expect(store.flags(FLASHCARD_FIELD).visible).toBe(true);
	});

	it("writes no card when unticked, when flashcards are disabled, or without a title", () => {
		const off = settingsWith({ flashcards: { enabled: false } });
		const kind = vocabKind(english);
		expect(kind.flashcard?.({ ...filled, [FLASHCARD_FIELD]: false }, english)).toBeNull();
		expect(kind.flashcard?.({ ...filled, [FLASHCARD_FIELD]: true }, off)).toBeNull();
		expect(kind.flashcard?.({ [FLASHCARD_FIELD]: true, [PROP.description]: "x" }, english)).toBeNull();
		expect(kind.flashcard?.({ [TITLE_FIELD]: "ねこ", [FLASHCARD_FIELD]: true }, english)).toEqual({ front: "ねこ", back: "" });
		const { store } = form({ settings: off });
		expect(store.flags(FLASHCARD_FIELD).visible).toBe(false);
		expect(store.flags(CARD_PREVIEW_FIELD).visible).toBe(false);
	});

	it.each<["both" | "one", string]>([
		["both", ":=:"],
		["one", ":::"],
	])("AC-9.1 previews the %s-way card line", (direction, sep) => {
		const settings = settingsWith({ flashcards: { direction } });
		const { kind, store } = form({ settings, values: filled });
		const preview = fieldOf(kind, CARD_PREVIEW_FIELD);
		const line = preview.type === "readonly" ? preview.compute(store.state(), settings) : "";
		expect(line).toBe(buildCardLine({ front: "食べる", back: "essen" }, sep));
		expect(store.flags(CARD_PREVIEW_FIELD).visible).toBe(true);
		store.set(FLASHCARD_FIELD, false);
		expect(store.flags(CARD_PREVIEW_FIELD).visible).toBe(false);
		expect(preview.type === "readonly" ? preview.compute(store.state(), settings) : "x").toBe("");
	});

	it("AC-9.2 adds the flashcard tag with the card line: ticked, flashcards on and a description (AC-9.5)", () => {
		const custom = settingsWith({ flashcards: { tag: "karte" } });
		const word = { [TITLE_FIELD]: "食べる", type: "verb", [PROP.description]: "to eat" };
		const tagsOf = (s: Settings, v: Record<string, Value>) => vocabKind(s).kindTags(v, "manabi").filter((t) => !t.startsWith("manabi/") && t !== "linker-include");
		expect(tagsOf(custom, { ...word, [FLASHCARD_FIELD]: true })).toEqual(["karte"]);
		expect(tagsOf(custom, { ...word, [FLASHCARD_FIELD]: false })).toEqual([]);
		expect(tagsOf(custom, { ...word, [PROP.description]: "" })).toEqual([]);
		expect(tagsOf(settingsWith({ flashcards: { enabled: false } }), word)).toEqual([]);
		expect(tagsOf(settingsWith({ flashcards: { tag: " " } }), word)).toEqual([]);
		expect(fieldOf(vocabKind(custom), FLASHCARD_FIELD).out?.tag).toBeUndefined();
	});

	it("AC-9.5 previews no card while the description is empty, and says the edit form adds it later", () => {
		const preview = fieldOf(vocabKind(english), CARD_PREVIEW_FIELD);
		if (preview.type !== "readonly") throw new Error("not readonly");
		const { store } = form({ values: { [TITLE_FIELD]: "食べる" } });
		expect(preview.compute(store.state(), english)).toBe(NO_CARD_YET);
		expect(NO_CARD_YET).toBe("No flashcard line until there is a description; editing the word later adds it.");
	});

	it("is a create-only toggle", () => {
		expect(fieldOf(vocabKind(english), FLASHCARD_FIELD)).toMatchObject({ type: "toggle", modes: ["create"] });
		expect(fieldOf(vocabKind(english), CARD_PREVIEW_FIELD)).toMatchObject({ type: "readonly", modes: ["create"] });
	});
});

describe("vocab forms in edit mode (AC-11.2, AC-11.3)", () => {
	const formIds = [...VERB_FORM_FIELDS, ...ADJECTIVE_FORM_FIELDS];
	const labels = (kind: NoteKind, ids: readonly string[]) => ids.map((id) => fieldOf(kind, id).label);

	it("AC-11.2 shows the 6 verb forms for a verb, labelled with English expression and Japanese form name", () => {
		const { kind, store } = form({ mode: "edit", values: { [VOCAB_TYPE_FIELD]: "verb" } });
		expect(visibleIds(store, formIds)).toEqual([...VERB_FORM_FIELDS]);
		expect(VERB_FORM_FIELDS).toEqual([PROP.formsMasu, PROP.formsTe, PROP.formsTa, PROP.formsNai, PROP.formsBa, PROP.formsVolitional]);
		expect(labels(kind, VERB_FORM_FIELDS)).toEqual([
			"Polite present · ます形 · masu-form",
			"Te-form (connecting, requests) · て形 · te-form",
			"Plain past · た形 · ta-form",
			"Plain negative · ない形 · nai-form",
			"Conditional (if) · ば形 · ba-form",
			"Volitional (let's) · 意向形 · ikou-kei",
		]);
	});

	it("AC-11.2 shows the 9 adjective forms for an adjective", () => {
		const { kind, store } = form({ mode: "edit", values: { [VOCAB_TYPE_FIELD]: "adjective" } });
		expect(visibleIds(store, formIds)).toEqual([...ADJECTIVE_FORM_FIELDS]);
		expect(labels(kind, ADJECTIVE_FORM_FIELDS)).toEqual([
			"Present affirmative, plain · 〜い",
			"Present affirmative, polite · 〜いです",
			"Present negative, plain · 〜くない",
			"Present negative, polite · 〜くないです / 〜くありません",
			"Past affirmative, plain · 〜かった",
			"Past affirmative, polite · 〜かったです",
			"Past negative, plain · 〜くなかった",
			"Past negative, polite · 〜くなかったです",
			"Adverb · 〜く",
		]);
	});

	it("#29 labels the adjective forms with na endings for a na-adjective, i endings otherwise", () => {
		const { kind, store } = form({ mode: "edit", values: { [VOCAB_TYPE_FIELD]: "adjective", [PROP.adjectiveClass]: "na" } });
		const dynamic = (s: FormState) => ADJECTIVE_FORM_FIELDS.map((id) => fieldOf(kind, id).labelOf?.(s));
		expect(dynamic(store.state())).toEqual([
			"Present affirmative, plain · 〜だ",
			"Present affirmative, polite · 〜です",
			"Present negative, plain · 〜じゃない",
			"Present negative, polite · 〜じゃないです / 〜ではありません",
			"Past affirmative, plain · 〜だった",
			"Past affirmative, polite · 〜でした",
			"Past negative, plain · 〜じゃなかった",
			"Past negative, polite · 〜ではありませんでした",
			"Adverb · 〜に",
		]);
		const plain = form({ mode: "edit", values: { [VOCAB_TYPE_FIELD]: "adjective", [PROP.adjectiveClass]: "i" } });
		expect(dynamic(plain.store.state())).toEqual(labels(kind, ADJECTIVE_FORM_FIELDS));
		const unset = form({ mode: "edit", values: { [VOCAB_TYPE_FIELD]: "adjective" } });
		expect(dynamic(unset.store.state())).toEqual(labels(kind, ADJECTIVE_FORM_FIELDS));
	});

	it.each<VocabType>(["noun", "adverb", "other"])("AC-11.2 shows no forms for a %s", (type) => {
		const { store } = form({ mode: "edit", values: { [VOCAB_TYPE_FIELD]: type } });
		expect(visibleIds(store, formIds)).toEqual([]);
	});

	it("shows no forms while creating", () => {
		const { store } = form({ values: { [VOCAB_TYPE_FIELD]: "verb" } });
		expect(visibleIds(store, formIds)).toEqual([]);
	});

	it("AC-11.3 makes every form a multi field in the forms group that contributes aliases", () => {
		const kind = vocabKind(english);
		for (const id of formIds) {
			expect(fieldOf(kind, id)).toMatchObject({ type: "multi", group: "forms", modes: ["edit"] });
			expect(fieldOf(kind, id).out).toEqual({ property: id, placeholder: id, alias: true, omitWhenEmpty: true });
		}
	});

	it("shows the kanji form only in edit mode", () => {
		expect(form().store.flags(PROP.kanjiForm).visible).toBe(false);
		expect(form({ mode: "edit" }).store.flags(PROP.kanjiForm).visible).toBe(true);
		expect(fieldOf(vocabKind(english), PROP.kanjiForm)).toMatchObject({ type: "multi", label: "Kanji form" });
	});
});

describe("vocab aliases (AC-10.8)", () => {
	const aliasesOf = (values: Values) => fieldAliases(vocabKind(english).fields, values);

	it("AC-10.8 contributes the reading when it differs from the title", () => {
		expect(aliasesOf({ [TITLE_FIELD]: "食べる", [PROP.reading]: "たべる" })).toEqual(["たべる"]);
		expect(aliasesOf({ [TITLE_FIELD]: "ねこ", [PROP.reading]: "ねこ" })).toEqual([]);
	});

	it("AC-11.3 contributes kanji form and comma-separated form variants, without duplicates", () => {
		const aliases = aliasesOf({
			[TITLE_FIELD]: "たべる",
			[PROP.reading]: "たべる",
			[PROP.kanjiForm]: "食べる, 喰べる",
			[PROP.formsMasu]: "食べます",
			[PROP.formsVolitional]: "食べよう, 食べましょう, 食べます",
			[PROP.meaningEn]: "to eat",
		});
		expect(aliases).toEqual(["食べる", "喰べる", "食べます", "食べよう", "食べましょう"]);
	});
});

describe("vocab type change (AC-11.5)", () => {
	const onChange = vocabKind(english).hooks?.onChange;
	const state = (values: Values, mode: FormMode = "edit"): FormState => ({ mode, values, source: {}, context: null, facts: {} });
	const verb = { [TITLE_FIELD]: "食べる", [PROP.formsMasu]: "食べます", [PROP.formsTe]: "食べて" };

	it("AC-11.5 asks whether to keep forms that no longer apply", () => {
		const prompt = onChange?.(VOCAB_TYPE_FIELD, "verb", "noun", state({ ...verb, [VOCAB_TYPE_FIELD]: "noun" }));
		expect(prompt).toEqual({
			id: KEEP_FORMS_PROMPT,
			message: "食べる is now a Noun. Its 2 verb forms are no longer shown.",
			choices: [
				{ id: "remove", label: "Remove forms" },
				{ id: "keep", label: "Keep forms" },
			],
		});
	});

	it("uses the singular for one adjective form", () => {
		const prompt = onChange?.(VOCAB_TYPE_FIELD, "adjective", "verb", state({ [TITLE_FIELD]: "大きい", [PROP.formsAdjAdverb]: "大きく" }));
		expect(prompt?.message).toBe("大きい is now a Verb. Its 1 adjective form is no longer shown.");
	});

	it("names the word generically when the title is blank", () => {
		const prompt = onChange?.(VOCAB_TYPE_FIELD, "adjective", "verb", state({ [TITLE_FIELD]: " ", [PROP.formsAdjAdverb]: "大きく" }));
		expect(prompt?.message).toBe("This word is now a Verb. Its 1 adjective form is no longer shown.");
	});

	it("AC-11.5 swaps the kind tag with the type", () => {
		const kind = vocabKind(english);
		expect(kind.kindTags({ [VOCAB_TYPE_FIELD]: "verb" }, "manabi")).toContain(vocabTag("manabi", "verb"));
		expect(kind.kindTags({ [VOCAB_TYPE_FIELD]: "noun" }, "manabi")).toContain(vocabTag("manabi", "noun"));
		expect(kind.kindTags({ [VOCAB_TYPE_FIELD]: "noun" }, "manabi")).not.toContain(vocabTag("manabi", "verb"));
	});

	it.each<[string, string, Value | undefined, Value | undefined, FormMode, Values]>([
		["another field changed", PROP.reading, "verb", "noun", "edit", verb],
		["the type did not change", VOCAB_TYPE_FIELD, "verb", "verb", "edit", verb],
		["the old type has no forms", VOCAB_TYPE_FIELD, "noun", "verb", "edit", verb],
		["no form of the old type is filled", VOCAB_TYPE_FIELD, "verb", "noun", "edit", { [TITLE_FIELD]: "食べる", [PROP.formsMasu]: " " }],
		["the form is being created", VOCAB_TYPE_FIELD, "verb", "noun", "create", verb],
	])("raises no prompt when %s", (_label, id, prev, next, mode, values) => {
		expect(onChange?.(id, prev, next, state(values, mode))).toBeNull();
	});
});

describe("vocab translation suggestions", () => {
	it("AC-8.1 suggests the English and native meaning of the title after typing pauses", async () => {
		const ports = translatingPorts(german, { en: { 食べる: "to eat" }, de: { 食べる: "essen" } });
		const clock = manualClock();
		const store = createFormStore({
			mode: "create",
			fields: vocabKind(german).fields,
			settings: german,
			ports,
			index: emptyIndex,
			values: { [VOCAB_TYPE_FIELD]: "verb", [TITLE_FIELD]: "食べる" },
			schedule: clock.schedule,
		});
		clock.advance(400);
		await Promise.resolve();
		await Promise.resolve();
		expect(store.state().values[PROP.meaningEn]).toBe("to eat");
		expect(store.state().values[PROP.meaningNative]).toBe("essen");
		expect(store.flags(PROP.meaningEn).source).toBe("auto");
	});
});

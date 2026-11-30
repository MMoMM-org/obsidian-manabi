/**
 * Vocab kind (PRD Feature 3, Feature 11, Detailed Feature Specification
 * Rules 1–7; SDD Data Storage Changes, vocab row). Reading, romaji, meanings,
 * classes and forms are declarative fields; kanji companions come through
 * `dynamicFields` + `companions`, the keep-forms question through `onChange`.
 */

import { buildCardLine, cardSeparator } from "../core/flashcard";
import { isEmptyValue } from "../core/form/store";
import { hasKanji, isKanaOnly, uniqueKanji } from "../core/kana";
import { kanaAssist } from "../core/romaji";
import { LINKER_INCLUDE_TAG, PROP, VOCAB_TYPES, vocabTag } from "../core/schema";
import type { Settings } from "../core/settings";
import type { FieldBase, FieldDef, FormState, IndexReader, KindRequest, Opt, Prompt, Value, VocabType } from "../core/types";
import type { KindFactory } from "./registry";
import {
	TITLE_FIELD,
	descriptionField,
	meaningEnField,
	meaningNativeField,
	nameDuplicate,
	romajiDerivation,
	romajiField,
	textValue,
	titleField,
	titleOf,
	translationDerivation,
} from "./shared";
import type { NoteKind, Values } from "./types";

export const VOCAB_TYPE_FIELD = "type";
export const FLASHCARD_FIELD = "add_flashcard";
/** The card preview while the back is empty (AC-9.5). */
export const NO_CARD_YET = "No flashcard line until there is a description; editing the word later adds it.";
export const CARD_PREVIEW_FIELD = "card_preview";
/** Companion toggle ids: prefix + the kanji. */
export const KANJI_NOTE_FIELD_PREFIX = "kanji_note:";
/** Verb class "Unknown": empty, so the property is omitted. */
export const UNKNOWN_VERB_CLASS = "";
export const KEEP_FORMS_PROMPT = "keep-forms";

const BOTH_MODES: FieldBase["modes"] = ["create", "edit"];
const FALLBACK_TYPE: VocabType = "other";

export const TYPE_LABELS: Record<VocabType, string> = {
	verb: "Verb",
	noun: "Noun",
	adjective: "Adjective",
	adverb: "Adverb",
	other: "Other",
};

export const VERB_CLASS_OPTIONS: Opt[] = [
	{ value: "godan", label: "Godan (u-verb)" },
	{ value: "ichidan", label: "Ichidan (ru-verb)" },
	{ value: "irregular", label: "Irregular (suru/kuru)" },
	{ value: UNKNOWN_VERB_CLASS, label: "Unknown" },
];

/** [property, English expression, Japanese form name or pattern] — labels as in the mockup. */
export const VERB_FORMS = [
	[PROP.formsMasu, "Polite present", "ます形 · masu-form"],
	[PROP.formsTe, "Te-form (connecting, requests)", "て形 · te-form"],
	[PROP.formsTa, "Plain past", "た形 · ta-form"],
	[PROP.formsNai, "Plain negative", "ない形 · nai-form"],
	[PROP.formsBa, "Conditional (if)", "ば形 · ba-form"],
	[PROP.formsVolitional, "Volitional (let's)", "意向形 · ikou-kei"],
] as const;

/** [property, English expression, i-adjective ending, na-adjective ending] (#29). */
export const ADJECTIVE_FORMS = [
	[PROP.formsAdjPresAffPlain, "Present affirmative, plain", "〜い", "〜だ"],
	[PROP.formsAdjPresAffPolite, "Present affirmative, polite", "〜いです", "〜です"],
	[PROP.formsAdjPresNegPlain, "Present negative, plain", "〜くない", "〜じゃない"],
	[PROP.formsAdjPresNegPolite, "Present negative, polite", "〜くないです / 〜くありません", "〜じゃないです / 〜ではありません"],
	[PROP.formsAdjPastAffPlain, "Past affirmative, plain", "〜かった", "〜だった"],
	[PROP.formsAdjPastAffPolite, "Past affirmative, polite", "〜かったです", "〜でした"],
	[PROP.formsAdjPastNegPlain, "Past negative, plain", "〜くなかった", "〜じゃなかった"],
	[PROP.formsAdjPastNegPolite, "Past negative, polite", "〜くなかったです", "〜ではありませんでした"],
	[PROP.formsAdjAdverb, "Adverb", "〜く", "〜に"],
] as const;

type AdjectiveForm = (typeof ADJECTIVE_FORMS)[number];

/** The ending a form row shows for an adjective class; i endings unless the class is `na`. */
export function adjectiveEnding(form: AdjectiveForm, adjectiveClass: Value | undefined): string {
	return adjectiveClass === "na" ? form[3] : form[2];
}

export const VERB_FORM_FIELDS: readonly string[] = VERB_FORMS.map(([id]) => id);
export const ADJECTIVE_FORM_FIELDS: readonly string[] = ADJECTIVE_FORMS.map(([id]) => id);

/** Types with a forms section, and the forms that apply to each. */
const FORMS_OF: Partial<Record<VocabType, readonly string[]>> = { verb: VERB_FORM_FIELDS, adjective: ADJECTIVE_FORM_FIELDS };

function vocabType(v: Value | undefined): VocabType {
	return VOCAB_TYPES.find((t) => t === v) ?? FALLBACK_TYPE;
}

function isType(s: FormState, type: VocabType): boolean {
	return s.values[VOCAB_TYPE_FIELD] === type;
}

function titleHasKanji(s: FormState): boolean {
	return hasKanji(textValue(s.values[TITLE_FIELD]));
}

function typeField(): FieldDef {
	return {
		id: VOCAB_TYPE_FIELD,
		label: "Type",
		type: "segmented",
		options: VOCAB_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] })),
		remember: "lastVocabType",
		modes: BOTH_MODES,
		group: "main",
		required: () => true,
		out: { placeholder: VOCAB_TYPE_FIELD },
	};
}

function readingHelp(settings: Settings): string {
	const base = "Kana. Shown because the word contains kanji.";
	return settings.romaji.kanaAssist ? `${base} Type romaji to get kana; type nn for ん before a vowel.` : base;
}

/** AC-3.2 / AC-3.3: required for a kanji title; a kana-only title is its own reading. */
function readingField(settings: Settings): FieldDef {
	return {
		id: PROP.reading,
		label: "Reading",
		help: readingHelp(settings),
		type: "text",
		modes: BOTH_MODES,
		group: "main",
		visible: (s) => s.mode === "edit" || titleHasKanji(s),
		required: titleHasKanji,
		derive: { deps: [TITLE_FIELD], sync: (s) => (isKanaOnly(textValue(s.values[TITLE_FIELD])) ? textValue(s.values[TITLE_FIELD]) : undefined) },
		...(settings.romaji.kanaAssist ? { assist: kanaAssist } : {}),
		out: { property: PROP.reading, placeholder: PROP.reading, alias: true, omitWhenEmpty: true },
	};
}

function kanjiFormField(): FieldDef {
	return {
		id: PROP.kanjiForm,
		label: "Kanji form",
		help: "Added later when you learn the kanji; becomes an alias.",
		type: "multi",
		modes: ["edit"],
		group: "main",
		out: { property: PROP.kanjiForm, placeholder: PROP.kanjiForm, alias: true, omitWhenEmpty: true },
	};
}

function classVisibility(id: string, type: VocabType): Pick<FieldBase, "id" | "modes" | "group" | "visible" | "out"> {
	return {
		id,
		modes: BOTH_MODES,
		group: "main",
		visible: (s) => isType(s, type),
		out: { property: id, placeholder: id, omitWhenEmpty: true },
	};
}

/** Verb class: a dropdown in the mockup, so a combobox without new text over the fixed options. */
function verbClassField(): FieldDef {
	const labels = new Map(VERB_CLASS_OPTIONS.map((o) => [o.value, o.label]));
	return {
		...classVisibility(PROP.verbClass, "verb"),
		label: "Verb class",
		type: "combobox",
		allowNew: false,
		suggest: () => VERB_CLASS_OPTIONS.map((o) => o.value),
		display: (value) => labels.get(value) ?? value,
	};
}

function classField(id: string, label: string, options: Opt[], type: VocabType): FieldDef {
	return { ...classVisibility(id, type), label, type: "segmented", options };
}

function formField(id: string, label: string, type: VocabType): FieldDef {
	return {
		id,
		label,
		type: "multi",
		modes: ["edit"],
		group: "forms",
		visible: (s: FormState) => isType(s, type),
		out: { property: id, placeholder: id, alias: true, omitWhenEmpty: true },
	};
}

function verbFormFields(): FieldDef[] {
	return VERB_FORMS.map(([id, english, japanese]) => formField(id, `${english} · ${japanese}`, "verb"));
}

/** Labels follow the adjective class: na endings for `na`, i endings otherwise (#29). */
function adjectiveFormFields(): FieldDef[] {
	return ADJECTIVE_FORMS.map((form) => {
		const [id, english] = form;
		const labelOf = (s: FormState): string => `${english} · ${adjectiveEnding(form, s.values[PROP.adjectiveClass])}`;
		return { ...formField(id, `${english} · ${adjectiveEnding(form, undefined)}`, "adjective"), labelOf };
	});
}

/**
 * Rule 4: `<title><separator><description>`; null when unticked, disabled or
 * untitled. An empty back is returned as such (the edit form finds the card
 * by its front); no line is written for it (cardLine, AC-9.5).
 */
function card(v: Values, settings: Settings): { front: string; back: string } | null {
	const front = textValue(v[TITLE_FIELD]);
	if (!settings.flashcards.enabled || v[FLASHCARD_FIELD] === false || front === "") return null;
	return { front, back: textValue(v[PROP.description]) };
}

/** A card line will be written: wanted, titled and with a back. */
function writesCard(v: Values, settings: Settings): boolean {
	const c = card(v, settings);
	return c !== null && c.back !== "";
}

/** The flashcard tag goes with the card line: none while there is no line. */
function cardTags(v: Values, settings: Settings): string[] {
	const tag = settings.flashcards.tag.trim();
	return tag !== "" && writesCard(v, settings) ? [tag] : [];
}

function flashcardFields(settings: Settings): FieldDef[] {
	const { enabled } = settings.flashcards;
	const toggle: FieldDef = {
		id: FLASHCARD_FIELD,
		label: "Add flashcard line",
		type: "toggle",
		modes: ["create"],
		group: "advanced",
		visible: () => enabled,
		derive: { deps: [], sync: () => true },
		out: { placeholder: FLASHCARD_FIELD },
	};
	const preview: FieldDef = {
		id: CARD_PREVIEW_FIELD,
		label: "Flashcard preview",
		type: "readonly",
		modes: ["create"],
		group: "advanced",
		visible: (s) => enabled && s.values[FLASHCARD_FIELD] !== false,
		compute: (s, st) => {
			const c = card(s.values, st);
			if (c === null) return "";
			return c.back === "" ? NO_CARD_YET : buildCardLine(c, cardSeparator(st.flashcards.direction));
		},
	};
	return [toggle, preview];
}

function vocabFields(settings: Settings): FieldDef[] {
	return [
		typeField(),
		titleField({ label: "Word" }),
		readingField(settings),
		kanjiFormField(),
		romajiField(settings, { derive: romajiDerivation({ from: [PROP.reading, TITLE_FIELD] }) }),
		meaningEnField(settings, { derive: translationDerivation({ from: TITLE_FIELD, to: "english" }) }),
		meaningNativeField(settings, { derive: translationDerivation({ from: TITLE_FIELD, to: "native" }) }),
		verbClassField(),
		classField(PROP.adjectiveClass, "Adjective class", [{ value: "i", label: "i" }, { value: "na", label: "na" }], "adjective"),
		...verbFormFields(),
		...adjectiveFormFields(),
		descriptionField(settings, { group: "advanced", fromMeaning: true }),
		...flashcardFields(settings),
	];
}

/** AC-3.6: kanji of the title that have no kanji note; none while the index is building. */
function kanjiWithoutNote(s: FormState, ix: IndexReader): string[] {
	if (s.mode !== "create" || ix.state !== "ready") return [];
	return uniqueKanji(textValue(s.values[TITLE_FIELD])).filter((k) => ix.findByName(k, ["kanji"]).length === 0);
}

function kanjiToggle(kanji: string): FieldDef {
	return { id: `${KANJI_NOTE_FIELD_PREFIX}${kanji}`, label: `Create kanji note ${kanji}`, type: "toggle", modes: ["create"], group: "main" };
}

function companions(s: FormState, ix: IndexReader): KindRequest[] {
	return kanjiWithoutNote(s, ix)
		.filter((k) => s.values[`${KANJI_NOTE_FIELD_PREFIX}${k}`] === true)
		.map((k) => ({ kind: "kanji", values: { [TITLE_FIELD]: k }, context: s.context, companions: [] }));
}

/** AC-11.5: in edit mode, a type change away from filled forms asks whether to keep them. */
function keepFormsPrompt(field: string, prev: Value | undefined, next: Value | undefined, s: FormState): Prompt | null {
	if (field !== VOCAB_TYPE_FIELD || s.mode !== "edit" || prev === next) return null;
	const oldType = vocabType(prev);
	const filled = (FORMS_OF[oldType] ?? []).filter((id) => !isEmptyValue(s.values[id]));
	if (filled.length === 0) return null;
	const forms = filled.length === 1 ? "form is" : "forms are";
	return {
		id: KEEP_FORMS_PROMPT,
		message: `${titleOf(s.values) || "This word"} is now a ${TYPE_LABELS[vocabType(next)]}. Its ${filled.length} ${oldType} ${forms} no longer shown.`,
		choices: [
			{ id: "remove", label: "Remove forms" },
			{ id: "keep", label: "Keep forms" },
		],
	};
}

export const vocabKind: KindFactory = (settings): NoteKind => ({
	id: "vocab",
	label: "Vocab",
	icon: "languages",
	fields: vocabFields(settings),
	dynamicFields: (s, ix) => kanjiWithoutNote(s, ix).map(kanjiToggle),
	kindTags: (v, root) => [vocabTag(root, vocabType(v[VOCAB_TYPE_FIELD])), LINKER_INCLUDE_TAG, ...cardTags(v, settings)],
	folder: { role: "vocab" },
	filename: (v) => textValue(v[TITLE_FIELD]),
	context: { inherit: true },
	duplicate: (v) => nameDuplicate(v, "vocab"),
	flashcard: card,
	hooks: { companions, onChange: keepFormsPrompt },
});

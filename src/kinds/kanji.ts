/**
 * Kanji kind (PRD Feature 4; SDD "Data Storage Changes", kanji row). The
 * title is the single character. On'yomi and kun'yomi are entered as rows
 * `reading | example word | meaning` (one per line); `computed` turns them into
 * the `on_readings` / `kun_readings` lists and the `{{reading_rows}}` table
 * rows. Vocab builds its kanji companions with `kanjiCompanionRequest`.
 */

import { cardSeparator } from "../core/flashcard";
import { isEmptyValue } from "../core/form/store";
import { isSingleKanji } from "../core/kana";
import { JLPT_LEVELS, LINKER_INCLUDE_TAG, PROP, kindTag } from "../core/schema";
import type { Settings } from "../core/settings";
import { nfc } from "../core/text";
import type { ContextNote, FieldBase, FieldDef, KindRequest, Problem, Value } from "../core/types";
import type { KindFactory } from "./registry";
import { TITLE_FIELD, descriptionField, descriptionSourceField, meaningEnField, meaningNativeField, textValue, titleField, translationDerivation } from "./shared";
import type { NoteKind, Values } from "./types";

export const ON_ROWS_FIELD = "on_reading_rows";
export const KUN_ROWS_FIELD = "kun_reading_rows";
export const READINGS_HELP_FIELD = "readings_help";
export const FLASHCARD_FIELD = "flashcard";
const FLASHCARD_PREVIEW_FIELD = `${FLASHCARD_FIELD}_preview`;
/** Template placeholder with the readings table rows (AC-4.2). */
export const READING_ROWS_PLACEHOLDER = "reading_rows";

export interface ReadingRow {
	reading: string;
	example: string;
	meaning: string;
}

/** Meanings suggested by Translate for the single character (AC-4.4). */
export interface MeaningSuggestion {
	en?: string;
	native?: string;
}

const CREATE_ONLY: FieldBase["modes"] = ["create"];
const BOTH_MODES: FieldBase["modes"] = ["create", "edit"];
const CELL_SEPARATOR = "|";
const STROKES = /^[1-9]\d?$/;
const KATAKANA_READING = /^[\p{Script=Katakana}ー]+$/u;
const HIRAGANA_READING = /^[\p{Script=Hiragana}.-]+$/u;
const KUN_MARKS = /[.-]/g;
const KATAKANA = /\p{Script=Katakana}/u;
const HIRAGANA = /\p{Script=Hiragana}/u;
const ROWS_HELP = "One row per line: reading | example word | meaning (example and meaning optional).";
const READINGS_EXPLANATION =
	"On'yomi (音読み) is the reading borrowed from Chinese. It is mostly used when the kanji is part of a compound word: 食事 しょくじ. Written in katakana. " +
	"Kun'yomi (訓読み) is the native Japanese reading, used when the kanji stands alone or with kana endings (okurigana): 食べる. Written in hiragana; a dot marks where the okurigana starts (た.べる).";

// ── Reading rows ───────────────────────────────────────────────────────

function parseRow(line: string): ReadingRow {
	const [reading = "", example = "", ...rest] = line.split(CELL_SEPARATOR);
	return { reading: reading.trim(), example: example.trim(), meaning: rest.join(CELL_SEPARATOR).trim() };
}

/** Non-blank lines as rows, NFC; a non-text value has no rows. */
export function parseReadingRows(v: Value | undefined): ReadingRow[] {
	if (typeof v !== "string") return [];
	return nfc(v)
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map(parseRow);
}

interface ReadingScript {
	label: string;
	name: string;
	whole: RegExp;
	kana: RegExp;
}

const ON_SCRIPT: ReadingScript = { label: "On'yomi", name: "katakana", whole: KATAKANA_READING, kana: KATAKANA };
const KUN_SCRIPT: ReadingScript = { label: "Kun'yomi", name: "hiragana", whole: HIRAGANA_READING, kana: HIRAGANA };

function rowProblem(row: ReadingRow, script: ReadingScript): Problem | null {
	if (row.reading === "") return { code: "reading-missing", message: "Each row needs a reading", severity: "error" };
	if (script.whole.test(row.reading) && script.kana.test(row.reading)) return null;
	const message = `${script.label} readings are written in ${script.name}: ${row.reading}`;
	return { code: "reading-script", message, severity: "error" };
}

function readingRowsField(id: string, script: ReadingScript): FieldDef {
	return {
		id,
		label: script.label,
		help: ROWS_HELP,
		type: "textarea",
		widget: "reading-rows",
		modes: CREATE_ONLY,
		group: "main",
		validate: (v) => {
			for (const row of parseReadingRows(v)) {
				const problem = rowProblem(row, script);
				if (problem) return problem;
			}
			return null;
		},
	};
}

/** The property keeps plain hiragana; the okurigana dot and affix dashes stay in the table only. */
function plainKun(reading: string): string {
	return reading.replace(KUN_MARKS, "");
}

function tableRow(row: ReadingRow): string {
	const cell = (s: string) => s.split(CELL_SEPARATOR).join(`\\${CELL_SEPARATOR}`);
	return `| ${cell(row.reading)} | ${cell(row.example)} | ${cell(row.meaning)} |`;
}

// ── Fields ─────────────────────────────────────────────────────────────

const NOT_ONE_KANJI: Problem = { code: "not-one-kanji", message: "Enter exactly one kanji", severity: "error" };

function kanjiTitleField(): FieldDef {
	return {
		...titleField({ label: "Kanji" }),
		validate: (v) => (typeof v === "string" && !isSingleKanji(v) ? NOT_ONE_KANJI : null),
	};
}

function readingsHelpField(): FieldDef {
	return {
		id: READINGS_HELP_FIELD,
		label: "Which reading when?",
		type: "readonly",
		modes: CREATE_ONLY,
		group: "main",
		compute: () => READINGS_EXPLANATION,
	};
}

function strokesField(): FieldDef {
	const problem: Problem = { code: "strokes", message: "Strokes must be a whole number from 1 to 99", severity: "error" };
	return {
		id: PROP.strokes,
		label: "Strokes",
		type: "text",
		modes: BOTH_MODES,
		group: "advanced",
		validate: (v) => (typeof v !== "string" || isEmptyValue(v) || STROKES.test(v.trim()) ? null : problem),
		out: { property: PROP.strokes, placeholder: PROP.strokes, omitWhenEmpty: true },
	};
}

function jlptField(): FieldDef {
	return {
		id: PROP.jlpt,
		label: "JLPT",
		type: "segmented",
		options: JLPT_LEVELS.map((level) => ({ value: level, label: level })),
		modes: BOTH_MODES,
		group: "advanced",
		out: { property: PROP.jlpt, placeholder: PROP.jlpt, omitWhenEmpty: true },
	};
}

/** Ticked by default; only an explicit `false` turns the card off. */
function cardWanted(v: Values, settings: Settings): boolean {
	return settings.flashcards.enabled && v[FLASHCARD_FIELD] !== false;
}

function flashcardFields(settings: Settings): FieldDef[] {
	const toggle: FieldDef = {
		id: FLASHCARD_FIELD,
		label: "Add flashcard line",
		type: "toggle",
		modes: CREATE_ONLY,
		group: "advanced",
		visible: () => settings.flashcards.enabled,
		derive: { deps: [], sync: () => true },
	};
	const preview: FieldDef = {
		id: FLASHCARD_PREVIEW_FIELD,
		label: "Flashcard preview",
		type: "readonly",
		modes: CREATE_ONLY,
		group: "advanced",
		visible: (s) => cardWanted(s.values, settings),
		compute: (s, current) => previewLine(s.values, current),
	};
	return [toggle, preview];
}

// ── Flashcard ──────────────────────────────────────────────────────────

/** Trimmed text, NFC (kanji and readings are compared as keys). */
function nfcText(v: Value | undefined): string {
	return nfc(textValue(v));
}

function cardBack(v: Values, settings: Settings): string {
	const preferred = descriptionSourceField(settings) ?? PROP.meaningEn;
	const other = preferred === PROP.meaningEn ? PROP.meaningNative : PROP.meaningEn;
	return nfcText(v[preferred]) || nfcText(v[other]);
}

/** An empty back is returned as such (the edit form finds the card by its front); no line is written for it (cardLine, AC-9.5). */
function card(v: Values, settings: Settings): { front: string; back: string } | null {
	const front = nfcText(v[TITLE_FIELD]);
	return front === "" ? null : { front, back: cardBack(v, settings) };
}

function writesCard(v: Values, settings: Settings): boolean {
	const c = card(v, settings);
	return cardWanted(v, settings) && c !== null && c.back !== "";
}

function previewLine(v: Values, settings: Settings): string {
	const c = card(v, settings);
	if (c === null || c.back === "") return "Enter the kanji and a meaning to preview the card; no line is written without a meaning";
	return `${c.front}${cardSeparator(settings.flashcards.direction)}${c.back}`;
}

// ── Kind ───────────────────────────────────────────────────────────────

function computed(v: Values): Record<string, Value> {
	const on = parseReadingRows(v[ON_ROWS_FIELD]);
	const kun = parseReadingRows(v[KUN_ROWS_FIELD]);
	const out: Record<string, Value> = {
		[PROP.onReadings]: on.map((r) => r.reading),
		[PROP.kunReadings]: kun.map((r) => plainKun(r.reading)),
		[READING_ROWS_PLACEHOLDER]: [...on, ...kun].map(tableRow).join("\n"),
	};
	const strokes = nfcText(v[PROP.strokes]);
	if (STROKES.test(strokes)) out[PROP.strokes] = Number(strokes);
	return out;
}

function fields(settings: Settings): FieldDef[] {
	const meaningLabel = (language: string) => `Meaning (${language})`;
	return [
		kanjiTitleField(),
		meaningEnField(settings, { label: meaningLabel, derive: translationDerivation({ from: TITLE_FIELD, to: "english" }) }),
		meaningNativeField(settings, { label: meaningLabel, derive: translationDerivation({ from: TITLE_FIELD, to: "native" }) }),
		{ ...descriptionField(settings, { fromMeaning: true }), visible: () => false },
		readingsHelpField(),
		readingRowsField(ON_ROWS_FIELD, ON_SCRIPT),
		readingRowsField(KUN_ROWS_FIELD, KUN_SCRIPT),
		strokesField(),
		jlptField(),
		...flashcardFields(settings),
	];
}

function kindTags(settings: Settings): NoteKind["kindTags"] {
	return (v, root) => {
		const tags = [kindTag(root, "kanji"), LINKER_INCLUDE_TAG];
		// The flashcard tag goes with the card line: none while there is no meaning.
		if (writesCard(v, settings) && settings.flashcards.tag.trim() !== "") tags.push(settings.flashcards.tag);
		return tags;
	};
}

export const kanjiKind: KindFactory = (settings) => ({
	id: "kanji",
	label: "Kanji",
	icon: "pen-line",
	fields: fields(settings),
	kindTags: kindTags(settings),
	folder: { role: "kanji" },
	filename: (v) => nfcText(v[TITLE_FIELD]),
	context: { inherit: true },
	duplicate: (v) => {
		const char = nfcText(v[TITLE_FIELD]);
		return isSingleKanji(char) ? [{ space: "char", value: char, kinds: ["kanji"] }] : [];
	},
	flashcard: (v, current) => (cardWanted(v, current) ? card(v, current) : null),
	computed,
});

/**
 * A kanji companion for the vocab form (AC-4.4): the character with meanings
 * pre-filled from a Translate suggestion, else empty. Throws on anything but
 * one kanji, which is a caller bug.
 */
export function kanjiCompanionRequest(char: string, context: ContextNote | null, suggestion: MeaningSuggestion = {}): KindRequest {
	const title = nfc(char).trim();
	if (!isSingleKanji(title)) throw new Error(`Kanji companion needs exactly one kanji: ${char}`);
	const meaning = (s: string | undefined) => (s === undefined || s.trim() === "" ? undefined : nfc(s).trim());
	return {
		kind: "kanji",
		values: { [TITLE_FIELD]: title, [PROP.meaningEn]: meaning(suggestion.en), [PROP.meaningNative]: meaning(suggestion.native) },
		context,
		companions: [],
	};
}

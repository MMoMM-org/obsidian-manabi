/**
 * "Add example sentence" form (PRD Feature 12; SDD Directory Map
 * kinds/sentence-form). A FormSpec, not a NoteKind: the confirmed values
 * become lines at the cursor via `core/sentence`, nothing is created.
 */

import { isEmptyValue } from "../core/form/store";
import { hasKanji } from "../core/kana";
import { kanaAssist } from "../core/romaji";
import { PROP } from "../core/schema";
import { sentenceLines } from "../core/sentence";
import type { Settings } from "../core/settings";
import type { Derivation, FieldBase, FieldDef, FormState, Value } from "../core/types";
import { meaningEnField, meaningNativeField, romajiDerivation, romajiField, translationDerivation } from "./shared";
import type { FormSpec } from "./types";

type Values = Readonly<Record<string, Value | undefined>>;

export const SENTENCE_FORM_ID = "sentence";
export const JAPANESE_FIELD = "ja";
export const READING_FIELD = "reading";
export const INCLUDE_READING_FIELD = "include_reading";
export const PREVIEW_FIELD = "preview";

const CREATE_ONLY: FieldBase["modes"] = ["create"];
const READING_HELP = "The sentence contains kanji, so romaji is generated only from a kana reading.";

function text(v: Value | undefined): string {
	return typeof v === "string" ? v.trim() : "";
}

/** A reading is asked for, and its line offered, only for a sentence with kanji (AC-12.3). */
function needsReading(v: Values): boolean {
	return hasKanji(text(v[JAPANESE_FIELD]));
}

function hasReading(s: FormState): boolean {
	return needsReading(s.values) && !isEmptyValue(s.values[READING_FIELD]);
}

/**
 * A kanji sentence is romanised from its reading only (none → no romaji,
 * AC-12.3); a kana sentence from itself, so a reading left over from an
 * earlier kanji version is ignored.
 */
function sentenceRomaji(): Derivation {
	const fromReading = romajiDerivation({ from: [READING_FIELD], sentence: true });
	const fromSentence = romajiDerivation({ from: [JAPANESE_FIELD], sentence: true });
	return {
		deps: [JAPANESE_FIELD, READING_FIELD],
		sync: (s, settings, ix) => (needsReading(s.values) ? fromReading : fromSentence).sync?.(s, settings, ix),
	};
}

/** The lines inserted at the cursor, in `sentenceOrder` with the configured icons (AC-12.2). */
export function sentenceOutput(v: Values, settings: Settings): string[] {
	return sentenceLines(
		{
			ja: text(v[JAPANESE_FIELD]),
			reading: text(v[READING_FIELD]),
			native: text(v[PROP.meaningNative]),
			en: text(v[PROP.meaningEn]),
			romaji: text(v[PROP.romaji]),
			includeReading: v[INCLUDE_READING_FIELD] === true && needsReading(v),
		},
		settings,
	);
}

export function sentenceForm(settings: Settings): FormSpec {
	const fields: FieldDef[] = [
		{ id: JAPANESE_FIELD, label: "Japanese", type: "text", modes: CREATE_ONLY, group: "main", required: () => true },
		{
			id: READING_FIELD,
			label: "Reading (optional)",
			help: READING_HELP,
			type: "text",
			modes: CREATE_ONLY,
			group: "main",
			visible: (s) => needsReading(s.values),
			...(settings.romaji.kanaAssist ? { assist: kanaAssist } : {}),
		},
		meaningNativeField(settings, { derive: translationDerivation({ from: JAPANESE_FIELD, to: "native" }) }),
		meaningEnField(settings, { derive: translationDerivation({ from: JAPANESE_FIELD, to: "english" }) }),
		romajiField(settings, { derive: sentenceRomaji() }),
		{
			id: INCLUDE_READING_FIELD,
			label: "Insert reading line",
			help: "Only available when a reading is entered. Order and icons come from the settings.",
			type: "toggle",
			modes: CREATE_ONLY,
			group: "main",
			visible: hasReading,
			derive: { deps: [JAPANESE_FIELD, READING_FIELD], sync: (s) => (hasReading(s) ? true : undefined) },
		},
		{
			id: PREVIEW_FIELD,
			label: "Inserted at the cursor",
			type: "readonly",
			modes: CREATE_ONLY,
			group: "main",
			compute: (s, current) => sentenceOutput(s.values, current).join("\n"),
		},
	];
	return { id: SENTENCE_FORM_ID, fields };
}

/**
 * Placeholder catalogue (PRD AC-15.2, AC-21.1): the placeholders each
 * template may use, with description, example and a typed sample value for
 * "Validate templates", plus the properties Manabi adds itself. Static and
 * independent of settings, so the generated help header — and with it the
 * bundled template hash (ADR-8) — never changes with settings.
 */

import { BOOK_CODE_PATTERN, CHAPTER_CODE_PATTERN, COLLECTION_CODE_PATTERN } from "../core/codes";
import { KIND_IDS, PROP } from "../core/schema";
import { BASE_PROPERTY_RULES, type PropertyRules } from "../core/template/engine";
import { buildHelpHeader } from "../core/template/header";
import type { PlaceholderDef, TemplateId, Value } from "../core/types";

export const TEMPLATE_IDS: readonly TemplateId[] = [...KIND_IDS, "home"];

/** The finished flashcard line, built by the caller from the card format (AC-9.1). */
export const CARD_LINE_PLACEHOLDER = "card_line";
/** Creation date, supplied by the caller. */
export const CREATED_PLACEHOLDER = "created";

interface Entry extends PlaceholderDef {
	sample: Value;
}

const ALL_KINDS: TemplateId[] = [...KIND_IDS];
/** Kinds with meanings and a flashcard line. */
const VOCAB_AND_KANJI: TemplateId[] = ["vocab", "kanji"];
const CODE_KINDS: TemplateId[] = ["book", "chapter", "exercise"];
const CHAPTER_CODE_KINDS: TemplateId[] = ["chapter", "exercise"];

function entry(name: string, description: string, example: string, kinds: TemplateId[], sample: Value = example): Entry {
	return { name, description, example, kinds, sample };
}

/** [property, description, example] of the vocab forms. */
const FORMS: ReadonlyArray<readonly [string, string, string]> = [
	[PROP.formsMasu, "Polite present (masu-form)", "食べます"],
	[PROP.formsTe, "Te-form", "食べて"],
	[PROP.formsTa, "Plain past (ta-form)", "食べた"],
	[PROP.formsNai, "Plain negative (nai-form)", "食べない"],
	[PROP.formsBa, "Conditional (ba-form)", "食べれば"],
	[PROP.formsVolitional, "Volitional", "食べよう"],
	[PROP.formsAdjPresAffPlain, "Adjective: present affirmative, plain", "高い"],
	[PROP.formsAdjPresAffPolite, "Adjective: present affirmative, polite", "高いです"],
	[PROP.formsAdjPresNegPlain, "Adjective: present negative, plain", "高くない"],
	[PROP.formsAdjPresNegPolite, "Adjective: present negative, polite", "高くないです"],
	[PROP.formsAdjPastAffPlain, "Adjective: past affirmative, plain", "高かった"],
	[PROP.formsAdjPastAffPolite, "Adjective: past affirmative, polite", "高かったです"],
	[PROP.formsAdjPastNegPlain, "Adjective: past negative, plain", "高くなかった"],
	[PROP.formsAdjPastNegPolite, "Adjective: past negative, polite", "高くなかったです"],
	[PROP.formsAdjAdverb, "Adjective as adverb", "高く"],
];

const ENTRIES: readonly Entry[] = [
	entry("title", "Title of the note (the file name)", "食べる", ALL_KINDS),
	entry(CREATED_PLACEHOLDER, "Creation date", "2026-11-11", ALL_KINDS),
	entry(PROP.description, "Short description", "to eat", ALL_KINDS),
	entry("type", "Word type: verb, noun, adjective, adverb or other", "verb", ["vocab"]),
	entry(PROP.reading, "Reading in kana", "たべる", ["vocab"]),
	entry(PROP.kanjiForm, "Kanji spellings of the word", "食べる", ["vocab"], ["食べる"]),
	entry(PROP.romaji, "Romaji", "taberu", ["vocab"]),
	entry(PROP.meaningEn, "English meaning", "to eat", VOCAB_AND_KANJI),
	entry(PROP.meaningNative, "Meaning in your native language", "essen", VOCAB_AND_KANJI),
	entry(PROP.verbClass, "Verb class: godan, ichidan or irregular", "ichidan", ["vocab"]),
	entry(PROP.adjectiveClass, "Adjective class: i or na", "i", ["vocab"]),
	...FORMS.map(([name, description, example]) => entry(name, description, example, ["vocab"])),
	entry("add_flashcard", "Set when a flashcard line is added (use in {{#if add_flashcard}})", "true", ["vocab"], true),
	entry(CARD_LINE_PLACEHOLDER, "The flashcard line: front, separator, back", "食べる (separator) to eat", VOCAB_AND_KANJI, "食べる:=:to eat"),
	entry("reading_rows", "Table rows of the on'yomi and kun'yomi readings", "| ショク | 食事 | meal |", ["kanji"]),
	entry(PROP.strokes, "Stroke count", "9", ["kanji"], 9),
	entry(PROP.jlpt, "JLPT level, N5 to N1", "N5", ["kanji", "grammar"]),
	entry(PROP.pattern, "Grammar pattern", "〜ている", ["grammar"]),
	entry(PROP.collectionCode, "Collection code", "time-expressions", ["collection"]),
	entry(PROP.bookName, "Name of the book", "Genki 1", ["book"]),
	entry(PROP.bookType, "Book type: study, work or utility", "study", ["book"]),
	entry(PROP.bookFamily, "Book family", "Genki", ["book"]),
	entry(PROP.bookLevel, "Book level", "Vol 1", ["book"]),
	entry(PROP.bookCode, "Book code", "GenSV1", CODE_KINDS),
	entry(PROP.nextChapter, "Number of the next chapter", "1", ["book"], 1),
	entry(PROP.book, "Link to the book", "[[Genki 1]]", ["chapter"]),
	entry(PROP.chapterNo, "Chapter number", "1", ["chapter"], 1),
	entry(PROP.chapterCode, "Chapter code", "GenSV1C01", CHAPTER_CODE_KINDS),
	entry(PROP.chapter, "Link to the chapter", "[[GenSV1C01 - Intro]]", ["exercise"]),
];

export const PLACEHOLDERS: readonly PlaceholderDef[] = ENTRIES.map(({ name, description, example, kinds }) => ({ name, description, example, kinds }));

export function placeholdersFor(id: TemplateId): PlaceholderDef[] {
	return PLACEHOLDERS.filter((p) => p.kinds.includes(id));
}

/** Typed sample values of a template's placeholders (used by "Validate templates"). */
export function sampleValues(id: TemplateId): Record<string, Value> {
	const out: Record<string, Value> = {};
	for (const e of ENTRIES) if (e.kinds.includes(id)) out[e.name] = Array.isArray(e.sample) ? [...e.sample] : e.sample;
	return out;
}

/** Tags (kind, book, chapter), aliases and creation date: every kind's note. */
const BASE = [PROP.tags, PROP.aliases, PROP.created];
const LINKED = [...BASE, "linker-include tag"];
const CARD = [...LINKED, "flashcard tag"];

/** Properties Manabi adds even when a template leaves them out; `x*` stands for every key starting with `x`. */
export const AUTO_KEYS: Readonly<Record<TemplateId, readonly string[]>> = {
	vocab: [...CARD, PROP.reading, PROP.kanjiForm, PROP.romaji, PROP.meaningEn, PROP.meaningNative, PROP.verbClass, PROP.adjectiveClass, "forms_*", PROP.description],
	kanji: [...CARD, PROP.onReadings, PROP.kunReadings, PROP.meaningEn, PROP.meaningNative, PROP.strokes, PROP.jlpt, PROP.description],
	grammar: [...LINKED, PROP.pattern, PROP.jlpt, PROP.description],
	collection: [...BASE, PROP.collectionCode, PROP.description],
	note: [...BASE, PROP.description],
	book: [...BASE, PROP.bookName, PROP.bookType, PROP.bookFamily, PROP.bookLevel, PROP.bookCode, PROP.nextChapter, PROP.description],
	chapter: [...BASE, PROP.book, PROP.bookCode, PROP.chapterNo, PROP.chapterCode, "banner*", PROP.description],
	exercise: [...BASE, PROP.chapter, PROP.bookCode, PROP.chapterCode, "banner*", PROP.description],
	home: [],
};

/** SDD type rules plus the code patterns of core/codes. */
export const PROPERTY_RULES: PropertyRules = {
	...BASE_PROPERTY_RULES,
	[PROP.bookCode]: { type: "pattern", pattern: BOOK_CODE_PATTERN },
	[PROP.collectionCode]: { type: "pattern", pattern: COLLECTION_CODE_PATTERN },
	[PROP.chapterCode]: { type: "pattern", pattern: CHAPTER_CODE_PATTERN },
};

/** A default template: the generated help header plus the bundled body (AC-15.2). Pure, so dev scripts can use it. */
export function defaultTemplateText(id: TemplateId, body: string): string {
	return buildHelpHeader(id, PLACEHOLDERS, AUTO_KEYS[id]) + body;
}

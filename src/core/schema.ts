/**
 * Note schema (SDD "Data Storage Changes", ADR-11): the single source of truth
 * for the tag root, tag and property names, enums, tag builders, slugs and
 * tag-root validation. Tag segments are lowercase; codes are lowercased in
 * tags and kept as entered in properties.
 */

import { nfc, nk, tagKey } from "./text";
import type { KindId, VocabType } from "./types";

export const DEFAULT_TAG_ROOT = "manabi";
export const LINKER_INCLUDE_TAG = "linker-include";
export const HANDSOFF_TAG = "handsoff";

export const KIND_IDS = [
	"vocab",
	"kanji",
	"grammar",
	"collection",
	"note",
	"book",
	"chapter",
	"exercise",
] as const satisfies readonly KindId[];
export const VOCAB_TYPES = ["verb", "noun", "adjective", "adverb", "other"] as const satisfies readonly VocabType[];
export const VERB_CLASSES = ["godan", "ichidan", "irregular"] as const;
export const ADJECTIVE_CLASSES = ["i", "na"] as const;
export const BOOK_TYPES = ["study", "work", "utility"] as const;
export const JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
/** Own-note sub-tag names that belong to another kind. */
export const RESERVED_NOTE_SUBTAGS = ["exercise"] as const;

export type VerbClass = (typeof VERB_CLASSES)[number];
export type AdjectiveClass = (typeof ADJECTIVE_CLASSES)[number];
export type BookType = (typeof BOOK_TYPES)[number];
export type JlptLevel = (typeof JLPT_LEVELS)[number];

/** Property names written to notes. */
export const PROP = {
	tags: "tags",
	aliases: "aliases",
	created: "created",
	description: "description",
	reading: "reading",
	kanjiForm: "kanji_form",
	romaji: "romaji",
	meaningEn: "meaning_en",
	meaningNative: "meaning_native",
	verbClass: "verb_class",
	adjectiveClass: "adjective_class",
	formsMasu: "forms_masu",
	formsTe: "forms_te",
	formsTa: "forms_ta",
	formsNai: "forms_nai",
	formsBa: "forms_ba",
	formsVolitional: "forms_volitional",
	formsAdjPresAffPlain: "forms_adj_pres_aff_plain",
	formsAdjPresAffPolite: "forms_adj_pres_aff_polite",
	formsAdjPresNegPlain: "forms_adj_pres_neg_plain",
	formsAdjPresNegPolite: "forms_adj_pres_neg_polite",
	formsAdjPastAffPlain: "forms_adj_past_aff_plain",
	formsAdjPastAffPolite: "forms_adj_past_aff_polite",
	formsAdjPastNegPlain: "forms_adj_past_neg_plain",
	formsAdjPastNegPolite: "forms_adj_past_neg_polite",
	formsAdjAdverb: "forms_adj_adverb",
	onReadings: "on_readings",
	kunReadings: "kun_readings",
	strokes: "strokes",
	jlpt: "jlpt",
	pattern: "pattern",
	collectionCode: "collection_code",
	bookCode: "book_code",
	bookName: "book_name",
	bookFamily: "book_family",
	bookType: "book_type",
	bookLevel: "book_level",
	nextChapter: "next_chapter",
	book: "book",
	chapter: "chapter",
	chapterNo: "chapter_no",
	chapterCode: "chapter_code",
} as const;

export type PropName = (typeof PROP)[keyof typeof PROP];

/** Kind tag of every kind except vocab (which needs a type): `R/<kind>`. */
export function kindTag(root: string, kind: Exclude<KindId, "vocab">): string {
	return `${root}/${kind}`;
}

export function vocabTag(root: string, type: VocabType): string {
	return `${root}/vocab/${type}`;
}

export function bookTag(root: string, code: string): string {
	return `${root}/book/${code.toLowerCase()}`;
}

export function chapterTag(root: string, code: string): string {
	return `${root}/chapter/${code.toLowerCase()}`;
}

export function collectionTag(root: string, code: string): string {
	return `${root}/collection/${code.toLowerCase()}`;
}

/** `R/note` or `R/note/<slug(sub)>`. */
export function noteTag(root: string, sub?: string): string {
	const segment = sub === undefined ? "" : slug(sub);
	return segment === "" ? kindTag(root, "note") : `${kindTag(root, "note")}/${segment}`;
}

/** The code of the first `<root>/<segment>/<code>` tag as a tag key (`tagKey`); null when none has a code. */
export function tagCode(tags: readonly string[], root: string, segment: string): string | null {
	const prefix = tagKey(`${root}/${segment}/`);
	const tag = tags.map(tagKey).find((t) => t.startsWith(prefix) && t.length > prefix.length);
	return tag === undefined ? null : tag.slice(prefix.length);
}

const SLUG_FORBIDDEN = /[#/\\:*?"<>|^[\]]/g;
const WHITESPACE_RUN = /\s+/g;

/** NFC, lowercase, whitespace → `-`, `# / \ : * ? " < > | ^ [ ]` removed. */
export function slug(s: string): string {
	return nfc(s).toLowerCase().replace(SLUG_FORBIDDEN, "").trim().replace(WHITESPACE_RUN, "-");
}

export type TagRootResult = { ok: true; value: string } | { ok: false; reason: "empty" | "whitespace" | "hash" | "slash" };

/** One tag segment without spaces, `#` or `/`. */
export function validateTagRoot(input: string): TagRootResult {
	const value = nfc(input);
	if (value === "") return { ok: false, reason: "empty" };
	if (/\s/.test(value)) return { ok: false, reason: "whitespace" };
	if (value.includes("#")) return { ok: false, reason: "hash" };
	if (value.includes("/")) return { ok: false, reason: "slash" };
	return { ok: true, value };
}

/** The refusal shown when a write targets a `handsoff` note (AC-10.9). */
export const HANDSOFF_MESSAGE = "This note is tagged handsoff. Manabi never changes it.";

/** The `handsoff` tag (AC-10.9), with or without `#`, any Latin case. */
export function isHandsoffTag(tag: string): boolean {
	return tagKey(tag) === nk(HANDSOFF_TAG);
}

/** Whether a frontmatter `tags` value (list or single string) carries the `handsoff` tag. */
export function hasHandsoffTag(tags: unknown): boolean {
	const list: unknown[] = Array.isArray(tags) ? tags : [tags];
	return list.some((t) => typeof t === "string" && isHandsoffTag(t));
}

/** A frontmatter list value (`tags`, `aliases`) as a list: a YAML list (strings only) or a comma/space separated string. */
export function frontmatterList(raw: unknown): string[] {
	if (typeof raw === "string") return raw.split(/[,\s]+/).filter((t) => t !== "");
	return Array.isArray(raw) ? raw.filter((t): t is string => typeof t === "string") : [];
}

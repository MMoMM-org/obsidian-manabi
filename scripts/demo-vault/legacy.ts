/**
 * The old vault schema (scripts/README.md, "build-demo-vault"): which Manabi
 * kind an old note becomes, its tags and the form values Manabi's own kinds
 * render it from. Dev-only; the plugin never reads the old schema.
 */

import { chapterCode } from "../../src/core/codes";
import { DEFAULT_TAG_ROOT, LINKER_INCLUDE_TAG, VERB_CLASSES, VOCAB_TYPES, bookTag, chapterTag, collectionTag } from "../../src/core/schema";
import { isKanaOnly } from "../../src/core/kana";
import { nfc, nk } from "../../src/core/text";
import type { ContextNote, KindId, Value } from "../../src/core/types";
import { contextTags } from "../../src/kinds/context";
import type { Counter } from "./report";

export interface OldNote {
	/** Vault-relative, NFC. */
	path: string;
	/** File name without `.md`, NFC. */
	title: string;
	fm: Readonly<Record<string, unknown>>;
	body: string;
}

export type TargetKind = Extract<KindId, "vocab" | "kanji" | "grammar" | "collection" | "note" | "book" | "chapter"> | "plain";

export interface MappedNote {
	kind: Exclude<TargetKind, "plain">;
	/** The form values (`title` and the kind's field ids). */
	values: Record<string, Value>;
	context: ContextNote | null;
	/** `YYYY-MM-DD`. */
	created: string;
	/** Hand-written aliases, kept next to the contributed ones. */
	aliases: string[];
	/** Context and foreign tags; the kind adds its own. */
	tags: string[];
}

export interface DemoSet {
	/** `nk` keys of the demo notes' titles. */
	names: Set<string>;
	/** Lowercase codes of the demo collections. */
	collections: Set<string>;
	/** Demo book notes by `nk` of their code. */
	books: Map<string, OldNote>;
}

export const DEMO_TAG = "kinko/demo";
const ROOT = DEFAULT_TAG_ROOT;
const OLD_ROOT = "manabi";
const CARD_TAG = "ankikaado";
const CHAPTER_NUMBER = /\d+/;
const CHAPTER_SUFFIX = /c\d+$/i;
const CHAPTER_TITLE = /^\S+ - (.+)$/;

/** Properties dropped by decision (user, 2026-11-17): version, per-note language flags, UI mode. */
const DROPPED = ["VaultVersion", "EnglishEnabled", "RomajiEnabled", "NativeLanguage", "NativePreferred", "obsidianUIMode"];
const BANNER = /^banner/;
const COMMON = ["tags", "aliases", "description", "Created"];

const VOCAB_FORMS: Readonly<Record<string, string>> = {
	NihongoMasu: "forms_masu",
	NihongoTe: "forms_te",
	NihongoTa: "forms_ta",
	NihongoNai: "forms_nai",
	NihongoBa: "forms_ba",
	NihongoVolitional: "forms_volitional",
};

/** Old properties each kind reads (besides COMMON); `BookName` is the title in Manabi (`book_name`). */
const CONSUMED: Readonly<Record<Exclude<TargetKind, "plain">, readonly string[]>> = {
	vocab: ["NihongoDictionary", "NihongoRomaji", "NihongoKanji", "NihongoVerbType", "TranslationEnglish", "TranslationNative", ...Object.keys(VOCAB_FORMS)],
	kanji: [],
	grammar: [],
	collection: ["CollectionCode"],
	note: [],
	book: ["BookType", "BookLevel", "BookFamily", "BookCode", "NextBookChapter"],
	chapter: ["Book", "BookFamily", "BookCode", "BookChapter", "ChapterCode"],
};

/** The note's tags as written, `#` removed, NFC. */
export function tagsOf(fm: Readonly<Record<string, unknown>>): string[] {
	const raw = fm["tags"];
	const list: unknown[] = Array.isArray(raw) ? raw : [raw];
	return list.filter((t): t is string => typeof t === "string" && t.trim() !== "").map((t) => nfc(t.trim().replace(/^#/, "")));
}

function text(v: unknown): string {
	if (typeof v === "number") return String(v);
	return typeof v === "string" ? nfc(v.trim()) : "";
}

const WIKILINK_VALUE = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

function textList(v: unknown): string[] {
	const list: unknown[] = Array.isArray(v) ? v : [v];
	return list.map(text).filter((s) => s !== "");
}

/** Kanji spellings and aliases are plain text in Manabi: `[[文]]` becomes `文` (the alias when there is one). */
function plainList(v: unknown, counts: Counter): string[] {
	return textList(v).map((s) =>
		s.replace(WIKILINK_VALUE, (_whole, target: string, alias: string | undefined) => {
			counts.add("link-to-text", 1, "property");
			return (alias ?? target).trim();
		}),
	);
}

export function targetKind(note: OldNote): TargetKind {
	const tags = tagsOf(note.fm);
	const has = (prefix: string): boolean => tags.some((t) => t === prefix || t.startsWith(`${prefix}/`));
	if (has("nihongo/vocab")) return "vocab";
	if (has("nihongo/grammar")) return "grammar";
	if (has("nihongo/collection")) return "collection";
	if (has("gakushuu/chapter") && text(note.fm["ChapterCode"]) !== "") return "chapter";
	if (has("gakushuu/book") && text(note.fm["BookCode"]) !== "") return "book";
	return has(OLD_ROOT) ? "note" : "plain";
}

export function demoSet(notes: readonly OldNote[]): DemoSet {
	const books = new Map<string, OldNote>();
	const collections = new Set<string>();
	for (const n of notes) {
		const kind = targetKind(n);
		if (kind === "book") books.set(nk(text(n.fm["BookCode"])), n);
		if (kind === "collection") collections.add(text(n.fm["CollectionCode"]).toLowerCase());
	}
	return { names: new Set(notes.map((n) => nk(n.title))), collections, books };
}

/** `gakushuu/<segment>/<family>/<code>` → the code; null for other tags. */
function oldCode(tag: string, segment: "book" | "chapter"): string | null {
	const parts = tag.split("/");
	return parts.length === 4 && parts[0] === "gakushuu" && parts[1] === segment ? (parts[3] ?? null) : null;
}

/** `goishuu/<code>` → the code; null for other tags. */
function collectionCode(tag: string): string | null {
	const parts = tag.split("/");
	return parts.length === 2 && parts[0] === "goishuu" ? (parts[1] ?? "").toLowerCase() : null;
}

/** Old-schema tags whose meaning is carried by the kind (kind, linker, card, own-note tags) or dropped. */
function isReplaced(tag: string): boolean {
	const root = tag.split("/")[0];
	return tag === DEMO_TAG || tag === LINKER_INCLUDE_TAG || tag === CARD_TAG || root === "nihongo" || root === OLD_ROOT || root === "gakushuu" || root === "goishuu";
}

/**
 * Frontmatter tags besides the kind's own: a chapter tag becomes the chapter
 * context's tags (book + chapter), a book tag the book tag, a collection tag
 * the Manabi collection tag when that collection is in the demo set. Other
 * old-schema tags go; foreign tags stay as written.
 */
export function frontmatterTags(tags: readonly string[], demo: DemoSet, counts: Counter): string[] {
	const out = tags.flatMap((tag): string[] => {
		const chapter = oldCode(tag, "chapter");
		if (chapter !== null) return contextTags(chapterContext(chapter), ROOT);
		const book = oldCode(tag, "book");
		if (book !== null) return [bookTag(ROOT, book)];
		const code = collectionCode(tag);
		if (code !== null && demo.collections.has(code)) return [collectionTag(ROOT, code)];
		if (code !== null) counts.add("tag-removed", 1, tag);
		return isReplaced(tag) ? [] : [tag];
	});
	return [...new Set(out)];
}

function chapterContext(code: string): ContextNote {
	return { path: "", kind: "chapter", bookCode: code.replace(CHAPTER_SUFFIX, ""), chapterCode: code, title: "", tags: [], props: {} };
}

/** An inline body tag: new tag, null to drop it, or the tag itself when it is not an old-schema tag. */
export function bodyTag(tag: string, demo: DemoSet): string | null {
	const chapter = oldCode(tag, "chapter");
	if (chapter !== null) return chapterTag(ROOT, chapter);
	const book = oldCode(tag, "book");
	if (book !== null) return bookTag(ROOT, book);
	const code = collectionCode(tag);
	if (code !== null) return demo.collections.has(code) ? collectionTag(ROOT, code) : null;
	const root = tag.split("/")[0];
	return tag === DEMO_TAG || root === "nihongo" || root === "gakushuu" ? null : tag;
}

/** Counts the old properties the mapping does not carry over: dropped by decision, or without a mapping. */
function countDropped(note: OldNote, kind: Exclude<TargetKind, "plain">, counts: Counter, options: MapOptions): void {
	const used = new Set([...COMMON, ...CONSUMED[kind]]);
	for (const key of Object.keys(note.fm)) {
		if (used.has(key) || (options.keepBannerProps === true && BANNER.test(key))) continue;
		const decided = DROPPED.includes(key) || BANNER.test(key);
		counts.add("property-dropped", 1, decided ? key : `${key} (no mapping)`);
	}
}

/** Keeps the keys with a non-empty value. */
function defined(values: Record<string, Value | undefined>): Record<string, Value> {
	const out: Record<string, Value> = {};
	for (const [k, v] of Object.entries(values)) if (v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0)) out[k] = v;
	return out;
}

function vocabValues(note: OldNote, counts: Counter): Record<string, Value> {
	const fm = note.fm;
	const type = tagsOf(fm).map((t) => t.split("/")[2]).find((t) => (VOCAB_TYPES as readonly unknown[]).includes(t));
	if (type === undefined) throw new Error(`${note.path}: no known vocab type tag`);
	const verbClass = text(fm["NihongoVerbType"]).toLowerCase();
	const forms = Object.fromEntries(Object.entries(VOCAB_FORMS).map(([old, prop]) => [prop, text(fm[old])]));
	return defined({
		title: note.title,
		type,
		reading: isKanaOnly(note.title) ? note.title : text(fm["NihongoDictionary"]),
		kanji_form: plainList(fm["NihongoKanji"], counts),
		romaji: text(fm["NihongoRomaji"]),
		meaning_en: text(fm["TranslationEnglish"]),
		meaning_native: text(fm["TranslationNative"]),
		verb_class: (VERB_CLASSES as readonly string[]).includes(verbClass) ? verbClass : undefined,
		...forms,
		description: text(fm["description"]),
		add_flashcard: true,
	});
}

function bookValues(note: OldNote): Record<string, Value> {
	const fm = note.fm;
	const next = Number(text(fm["NextBookChapter"]));
	return defined({
		title: note.title,
		book_type: text(fm["BookType"]).toLowerCase(),
		book_family: text(fm["BookFamily"]),
		book_level: text(fm["BookLevel"]),
		book_code: text(fm["BookCode"]),
		next_chapter: Number.isInteger(next) && next > 0 ? next : undefined,
		description: text(fm["description"]),
	});
}

function chapterValues(note: OldNote): Record<string, Value> {
	const fm = note.fm;
	const code = text(fm["BookCode"]);
	const n = Number(CHAPTER_NUMBER.exec(text(fm["BookChapter"]))?.[0] ?? Number.NaN);
	const expected = Number.isInteger(n) ? chapterCode(code, n) : "";
	if (nk(expected) !== nk(text(fm["ChapterCode"]))) throw new Error(`${note.path}: chapter code ${text(fm["ChapterCode"])} is not ${expected}`);
	const title = CHAPTER_TITLE.exec(note.title)?.[1] ?? note.title;
	return defined({ title, book_code: code, chapter_no: n, description: text(fm["description"]) });
}

function noteSubtag(note: OldNote): string | undefined {
	return tagsOf(note.fm).find((t) => t.startsWith(`${OLD_ROOT}/`))?.slice(OLD_ROOT.length + 1);
}

function valuesOf(note: OldNote, kind: Exclude<TargetKind, "plain">, counts: Counter): Record<string, Value> {
	const description = text(note.fm["description"]);
	switch (kind) {
		case "vocab":
			return vocabValues(note, counts);
		case "book":
			return bookValues(note);
		case "chapter":
			return chapterValues(note);
		case "collection":
			return defined({ title: note.title, collection_code: text(note.fm["CollectionCode"]).toLowerCase(), description });
		case "note":
			return defined({ title: note.title, subtag: noteSubtag(note), description });
		case "grammar":
			return defined({ title: note.title, description });
		case "kanji":
			throw new Error(`${note.path}: an old kanji note has no mapping; pass its MappedNote to convertNote`);
	}
}

/** The book of a chapter as the form's context, when the book is in the demo set. */
function bookContext(note: OldNote, demo: DemoSet): ContextNote | null {
	const book = demo.books.get(nk(text(note.fm["BookCode"])));
	if (book === undefined) return null;
	return { path: book.path, kind: "book", bookCode: text(book.fm["BookCode"]), title: book.title, tags: [], props: {} };
}

function createdOf(note: OldNote): string {
	const created = text(note.fm["Created"]);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(created)) throw new Error(`${note.path}: Created must be a YYYY-MM-DD date`);
	return created;
}

export interface MapOptions {
	/** `banner*` properties are carried over by the caller, so they are not counted as dropped. */
	keepBannerProps?: boolean;
}

export function mapNote(note: OldNote, kind: Exclude<TargetKind, "plain">, demo: DemoSet, counts: Counter, options: MapOptions = {}): MappedNote {
	const created = createdOf(note);
	countDropped(note, kind, counts, options);
	const own = kind === "book" || kind === "chapter";
	return {
		kind,
		created,
		context: kind === "chapter" ? bookContext(note, demo) : null,
		values: valuesOf(note, kind, counts),
		aliases: plainList(note.fm["aliases"], counts),
		tags: own ? [] : frontmatterTags(tagsOf(note.fm), demo, counts),
	};
}

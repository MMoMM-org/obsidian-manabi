/**
 * Where a note belongs and its direct neighbours, for the side panel (SDD
 * AC-14.4; mockups/index.html: Side panel). A study note belongs to the
 * chapter of its first `R/chapter/<code>` tag, a chapter to the book of its
 * `book_code`; a note without a chapter tag to the book of its first
 * `R/book/<code>` tag. Inside a chapter the notes keep the order of the
 * `manabi-chapter-notes` block: kind group, then title.
 */

import { uniqueKanji } from "./kana";
import { PROP, chapterTag } from "./schema";
import { tagKey } from "./text";
import type { IndexReader, KindId, NoteSummary } from "./types";

export interface Place {
	book: NoteSummary | null;
	chapter: NoteSummary | null;
}

export interface Neighbours {
	previous: NoteSummary | null;
	next: NoteSummary | null;
}

/** Kind groups of a chapter, in the `manabi-chapter-notes` order. */
export const CHAPTER_MEMBER_KINDS: readonly KindId[] = ["vocab", "kanji", "grammar", "collection", "note", "exercise"];

const NO_PLACE: Place = Object.freeze({ book: null, chapter: null });

function codeText(value: unknown): string | null {
	if (typeof value === "number") return String(value);
	if (typeof value !== "string" || value.trim() === "") return null;
	return value.trim();
}

/** The code of the first `<root>/<segment>/<code>` tag, or null. */
function tagCode(note: NoteSummary, root: string, segment: string): string | null {
	const prefix = tagKey(`${root}/${segment}/`);
	const tag = note.tags.map(tagKey).find((t) => t.startsWith(prefix) && t.length > prefix.length);
	return tag === undefined ? null : tag.slice(prefix.length);
}

function bookOf(index: IndexReader, code: string | null): NoteSummary | null {
	return code === null ? null : (index.bookByCode(code) ?? null);
}

export function placeOf(index: IndexReader, note: NoteSummary, root: string): Place {
	if (note.kind === "book") return NO_PLACE;
	if (note.kind === "chapter") return { book: bookOf(index, codeText(note.props[PROP.bookCode])), chapter: null };
	const chapterCode = tagCode(note, root, "chapter");
	if (chapterCode !== null) {
		const chapter = index.chapterByCode(chapterCode) ?? null;
		return { book: chapter === null ? null : bookOf(index, codeText(chapter.props[PROP.bookCode])), chapter };
	}
	return { book: bookOf(index, tagCode(note, root, "book")), chapter: null };
}

function around(list: readonly NoteSummary[], note: NoteSummary): Neighbours {
	const at = list.findIndex((n) => n.path === note.path);
	if (at === -1) return { previous: null, next: null };
	return { previous: list[at - 1] ?? null, next: list[at + 1] ?? null };
}

/** Previous and next chapter of the same book by `chapter_no`. */
export function chapterNeighbours(index: IndexReader, chapter: NoteSummary): Neighbours {
	const bookCode = codeText(chapter.props[PROP.bookCode]);
	return bookCode === null ? { previous: null, next: null } : around(index.chaptersOf(bookCode), chapter);
}

function byTitle(a: NoteSummary, b: NoteSummary): number {
	return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
}

function memberOrder(a: NoteSummary, b: NoteSummary): number {
	const group = (n: NoteSummary): number => CHAPTER_MEMBER_KINDS.indexOf(n.kind as KindId);
	return group(a) - group(b) || byTitle(a, b);
}

/** The chapter's study notes, by kind group, then title. */
export function chapterMembers(index: IndexReader, chapter: NoteSummary, root: string): NoteSummary[] {
	const code = codeText(chapter.props[PROP.chapterCode]);
	if (code === null) return [];
	return index
		.byTag(chapterTag(root, code))
		.filter((n) => n.path !== chapter.path && n.kind !== null && CHAPTER_MEMBER_KINDS.includes(n.kind))
		.sort(memberOrder);
}

/** Previous and next note inside the chapter. */
export function memberNeighbours(index: IndexReader, note: NoteSummary, chapter: NoteSummary, root: string): Neighbours {
	return around(chapterMembers(index, chapter, root), note);
}

/** Kanji notes of the characters in the title and `kanji_form`, in order of appearance. */
export function relatedKanji(index: IndexReader, note: NoteSummary): NoteSummary[] {
	const form = codeText(note.props[PROP.kanjiForm]) ?? "";
	return uniqueKanji(`${note.title}${form}`).flatMap((ch) => index.findByName(ch, ["kanji"]).filter((k) => k.path !== note.path));
}

/** A collection note whose own code is `code`. */
function isCollection(n: NoteSummary, code: string): boolean {
	const own = codeText(n.props[PROP.collectionCode]);
	return n.kind === "collection" && own !== null && tagKey(own) === code;
}

/** Collection notes whose own `R/collection/<code>` tag the note carries, by title. */
export function relatedCollections(index: IndexReader, note: NoteSummary, root: string): NoteSummary[] {
	const prefix = tagKey(`${root}/collection/`);
	const tags = note.tags.filter((t) => tagKey(t).startsWith(prefix));
	const found = new Map<string, NoteSummary>();
	for (const tag of tags) {
		const code = tagKey(tag).slice(prefix.length);
		for (const c of index.byTag(tag)) if (isCollection(c, code) && c.path !== note.path) found.set(c.path, c);
	}
	return [...found.values()].sort(byTitle);
}

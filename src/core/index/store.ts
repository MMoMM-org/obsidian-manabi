/**
 * IndexStore: the in-memory maps behind the VaultIndex (SDD Internal API
 * Changes; ADR-3). Pure: the service feeds it notes from the metadata cache,
 * debounces the returned `IndexChange`s and hands them to `publish`.
 * Keys: paths by `nfc`, names, tags and codes by `nk`, so matching is exact
 * (AC-13.5) and NFD/NFC spellings meet. Classification is injected (T3.1).
 */

import { HANDSOFF_TAG, PROP } from "../schema";
import { nfc, nk } from "../text";
import type { IndexChange, IndexDirtyFlag, IndexFilter, KindId, NoteSummary, VaultIndex } from "../types";

/** One note as read from the metadata cache. */
export interface NoteInput {
	path: string;
	mtime: number;
	/** All tags of the note, with or without `#`. */
	tags: readonly string[];
	frontmatter: Readonly<Record<string, unknown>> | null | undefined;
}

export type ClassifyNote = (note: { path: string; tags: readonly string[] }) => KindId | null;

export interface IndexStoreOptions {
	classify: ClassifyNote;
	/** Frontmatter keys kept in `NoteSummary.props` (the kinds' `out.property`). */
	propWhitelist: readonly string[];
}

export interface IndexStore extends VaultIndex {
	upsert(note: NoteInput): IndexChange;
	remove(path: string): IndexChange;
	rename(oldPath: string, note: NoteInput): IndexChange;
	/** Delivers the filtered part of `change` to each subscriber. */
	publish(change: IndexChange): void;
	markReady(): void;
}

/** Properties the store itself reads for code lookups and chapter order. */
const STORE_PROPS = [PROP.bookCode, PROP.chapterCode, PROP.chapterNo];
const MD_EXTENSION = /\.md$/i;

function emptyChange(): IndexChange {
	return { added: [], removed: [], changed: [] };
}

function isEmpty(c: IndexChange): boolean {
	return c.added.length === 0 && c.removed.length === 0 && c.changed.length === 0;
}

function stripHash(tag: string): string {
	return tag.startsWith("#") ? tag.slice(1) : tag;
}

function tagKey(tag: string): string {
	return nk(stripHash(tag));
}

function titleOf(path: string): string {
	const base = path.slice(path.lastIndexOf("/") + 1);
	return nfc(base.replace(MD_EXTENSION, ""));
}

function aliasesOf(fm: Readonly<Record<string, unknown>>): string[] {
	const raw = fm[PROP.aliases];
	const list: unknown[] = Array.isArray(raw) ? raw : [raw];
	return list.filter((a): a is string => typeof a === "string").map(nfc);
}

function codeKey(value: unknown): string | null {
	if (typeof value === "string" && value.trim() !== "") return nk(value);
	if (typeof value === "number") return String(value);
	return null;
}

/** Numbers and numeric strings count; blank, missing or other values sort last. */
function chapterNo(s: NoteSummary): number {
	const raw = s.props[PROP.chapterNo];
	if (typeof raw === "number") return Number.isNaN(raw) ? Infinity : raw;
	if (typeof raw !== "string" || raw.trim() === "") return Infinity;
	const n = Number(raw);
	return Number.isFinite(n) ? n : Infinity;
}

function byPathOrder(a: NoteSummary, b: NoteSummary): number {
	return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sameProps(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): boolean {
	const keys = Object.keys(a);
	return (
		keys.length === Object.keys(b).length &&
		keys.every((k) => k in b && JSON.stringify(a[k]) === JSON.stringify(b[k]))
	);
}

/** What changed between two summaries of one note; mtime alone is not a change. */
export function diffSummaries(old: NoteSummary, next: NoteSummary): Set<IndexDirtyFlag> {
	const dirty = new Set<IndexDirtyFlag>();
	if (nfc(old.path) !== nfc(next.path)) dirty.add("path");
	if (old.kind !== next.kind) dirty.add("kind");
	if (!sameList(old.tags, next.tags)) dirty.add("tags");
	if (!sameList(old.aliases, next.aliases)) dirty.add("aliases");
	if (!sameProps(old.props, next.props)) dirty.add("props");
	return dirty;
}

/** Key → (path key → summary). */
class MultiMap {
	private readonly buckets = new Map<string, Map<string, NoteSummary>>();

	add(key: string, pathKey: string, s: NoteSummary): void {
		let bucket = this.buckets.get(key);
		if (bucket === undefined) {
			bucket = new Map();
			this.buckets.set(key, bucket);
		}
		bucket.set(pathKey, s);
	}

	delete(key: string, pathKey: string): void {
		const bucket = this.buckets.get(key);
		if (bucket === undefined) return;
		bucket.delete(pathKey);
		if (bucket.size === 0) this.buckets.delete(key);
	}

	values(key: string): NoteSummary[] {
		return [...(this.buckets.get(key)?.values() ?? [])];
	}

	/** Lowest path, so duplicates resolve deterministically. */
	first(key: string): NoteSummary | undefined {
		let best: NoteSummary | undefined;
		for (const s of this.buckets.get(key)?.values() ?? []) {
			if (best === undefined || byPathOrder(s, best) < 0) best = s;
		}
		return best;
	}
}

interface Subscription {
	filter: IndexFilter;
	cb: (c: IndexChange) => void;
}

function matcher(filter: IndexFilter): (s: NoteSummary) => boolean {
	const kinds = filter.kinds === undefined ? null : new Set<KindId | null>(filter.kinds);
	const tags = filter.tags === undefined ? null : new Set(filter.tags.map(tagKey));
	const paths = filter.paths === undefined ? null : new Set(filter.paths.map(nfc));
	return (s) =>
		(kinds === null || kinds.has(s.kind)) &&
		(tags === null || s.tags.some((t) => tags.has(tagKey(t)))) &&
		(paths === null || paths.has(nfc(s.path)));
}

/** The part of `change` whose old or new state matches `filter`. */
export function filterChange(change: IndexChange, filter: IndexFilter): IndexChange {
	const matches = matcher(filter);
	return {
		added: change.added.filter(matches),
		removed: change.removed.filter(matches),
		changed: change.changed.filter((c) => matches(c.old) || matches(c.new)),
	};
}

export function createIndexStore(options: IndexStoreOptions): IndexStore {
	const keep = [...new Set([...options.propWhitelist, ...STORE_PROPS])];
	const byPath = new Map<string, NoteSummary>();
	const byKind = new MultiMap();
	const byTag = new MultiMap();
	const byName = new MultiMap();
	const books = new MultiMap();
	const chapters = new MultiMap();
	const chaptersByBook = new MultiMap();
	const subscriptions = new Set<Subscription>();
	let state: VaultIndex["state"] = "building";

	function summarize(input: NoteInput): NoteSummary {
		const fm = input.frontmatter ?? {};
		const tags = [...new Set(input.tags.map((t) => nfc(stripHash(t))))];
		const props: Record<string, unknown> = {};
		for (const key of keep) if (fm[key] !== undefined) props[key] = fm[key];
		return {
			path: input.path,
			kind: options.classify({ path: input.path, tags }),
			title: titleOf(input.path),
			mtime: input.mtime,
			handsoff: tags.some((t) => tagKey(t) === HANDSOFF_TAG),
			tags,
			aliases: aliasesOf(fm),
			props,
		};
	}

	/** Every (map, key) a summary occupies besides `byPath`. */
	function entries(s: NoteSummary): Array<[MultiMap, string]> {
		const out: Array<[MultiMap, string]> = [];
		if (s.kind !== null) out.push([byKind, s.kind]);
		for (const tag of new Set(s.tags.map(tagKey))) out.push([byTag, tag]);
		for (const name of new Set([s.title, ...s.aliases].map(nk))) out.push([byName, name]);
		const book = codeKey(s.props[PROP.bookCode]);
		const chapter = codeKey(s.props[PROP.chapterCode]);
		if (s.kind === "book" && book !== null) out.push([books, book]);
		if (s.kind === "chapter" && chapter !== null) out.push([chapters, chapter]);
		if (s.kind === "chapter" && book !== null) out.push([chaptersByBook, book]);
		return out;
	}

	function insert(s: NoteSummary): void {
		const key = nfc(s.path);
		byPath.set(key, s);
		for (const [map, k] of entries(s)) map.add(k, key, s);
	}

	function drop(s: NoteSummary): void {
		const key = nfc(s.path);
		byPath.delete(key);
		for (const [map, k] of entries(s)) map.delete(k, key);
	}

	/**
	 * Stores `next` in place of `old`. A different note already at next's
	 * path (a rename onto it) is dropped first, so none of its map entries
	 * linger: with a known `old` it is reported as removed beside the
	 * old -> next change; with an unknown `old` it is the base of the diff.
	 */
	function replace(old: NoteSummary | undefined, next: NoteSummary): IndexChange {
		const change = emptyChange();
		const clash = byPath.get(nfc(next.path));
		if (old !== undefined) drop(old);
		if (clash !== undefined && clash !== old) {
			drop(clash);
			if (old !== undefined) change.removed.push(clash);
		}
		insert(next);
		const base = old ?? clash;
		if (base === undefined) change.added.push(next);
		else {
			const dirty = diffSummaries(base, next);
			if (dirty.size > 0) change.changed.push({ old: base, new: next, dirty });
		}
		return change;
	}

	return {
		get state() {
			return state;
		},
		markReady() {
			state = "ready";
		},
		get: (path) => byPath.get(nfc(path)),
		byKind: (k) => byKind.values(k),
		byTag: (tag) => byTag.values(tagKey(tag)),
		findByName(name, kinds) {
			const found = byName.values(nk(name));
			if (kinds === undefined) return found;
			const allowed = new Set<KindId | null>(kinds);
			return found.filter((s) => allowed.has(s.kind));
		},
		bookByCode: (code) => books.first(nk(code)),
		chapterByCode: (code) => chapters.first(nk(code)),
		chaptersOf: (bookCode) =>
			chaptersByBook.values(nk(bookCode)).sort((a, b) => chapterNo(a) - chapterNo(b) || byPathOrder(a, b)),
		upsert(note) {
			return replace(byPath.get(nfc(note.path)), summarize(note));
		},
		remove(path) {
			const old = byPath.get(nfc(path));
			const change = emptyChange();
			if (old === undefined) return change;
			drop(old);
			change.removed.push(old);
			return change;
		},
		rename(oldPath, note) {
			return replace(byPath.get(nfc(oldPath)), summarize(note));
		},
		subscribe(filter, cb) {
			const sub: Subscription = { filter, cb };
			subscriptions.add(sub);
			return () => subscriptions.delete(sub);
		},
		publish(change) {
			if (isEmpty(change)) return;
			for (const sub of [...subscriptions]) {
				// an earlier callback may have unsubscribed this one
				if (!subscriptions.has(sub)) continue;
				const part = filterChange(change, sub.filter);
				if (isEmpty(part)) continue;
				try {
					sub.cb(part);
				} catch (e) {
					console.error("manabi: index subscriber failed", e);
				}
			}
		},
	};
}

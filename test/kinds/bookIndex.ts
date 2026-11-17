/**
 * A real index store seeded with the source-vault traces of the SDD example
 * "Chapter numbering": gensv1 (chapters {0}, stored 1), msa1 (chapters {1, 2},
 * stored "3") and mwa1 (chapters {1, 2}). Used by the book, chapter and
 * exercise kind tests.
 */

import { createIndexStore, type IndexStore, type NoteInput } from "../../src/core/index/store";
import { HANDSOFF_TAG, PROP, bookTag, chapterTag, kindTag } from "../../src/core/schema";
import { createFormStore, type FormStore } from "../../src/core/form/store";
import { defaultData, type Settings } from "../../src/core/settings";
import type { ContextNote, FieldDef, FormMode, IndexReader, NoteSummary, Value } from "../../src/core/types";
import { contextPrefill } from "../../src/kinds/context";
import { classifier } from "../../src/kinds/registry";
import type { NoteKind } from "../../src/kinds/types";
import { manualClock, portsFor } from "./fixtures";

const R = "manabi";
const WHITELIST = [PROP.bookFamily, PROP.bookLevel, PROP.bookType, PROP.bookName, PROP.nextChapter, PROP.chapter, "banner"];

export interface BookSeed {
	path: string;
	code: string;
	family?: string;
	level?: string;
	next?: unknown;
	handsoff?: boolean;
	extra?: Record<string, unknown>;
}

export function bookNote(b: BookSeed): NoteInput {
	const fm: Record<string, unknown> = { [PROP.bookCode]: b.code, ...b.extra };
	if (b.family !== undefined) fm[PROP.bookFamily] = b.family;
	if (b.level !== undefined) fm[PROP.bookLevel] = b.level;
	if (b.next !== undefined) fm[PROP.nextChapter] = b.next;
	const tags = [kindTag(R, "book"), bookTag(R, b.code), ...(b.handsoff === true ? [HANDSOFF_TAG] : [])];
	return { path: b.path, mtime: 1, tags, frontmatter: fm };
}

export function chapterNote(bookCode: string, no: unknown, code: string, title: string, dir = "Books"): NoteInput {
	return {
		path: `${dir}/${code} - ${title}.md`,
		mtime: 1,
		tags: [kindTag(R, "chapter"), bookTag(R, bookCode), chapterTag(R, code)],
		frontmatter: { [PROP.bookCode]: bookCode, [PROP.chapterNo]: no, [PROP.chapterCode]: code },
	};
}

export const GENKI: BookSeed = { path: "Books/Genki/Vol 1/Genki Vol 1.md", code: "GenSV1", family: "Genki", level: "Vol 1", next: 1 };
export const MSA1: BookSeed = { path: "Books/Marugoto/A1/Marugoto A1 Katsudoo.md", code: "MSA1", family: "Marugoto", level: "A1", next: "3" };
export const MWA1: BookSeed = { path: "Books/Marugoto/A1/Marugoto A1 Rikai.md", code: "MWA1", family: "Marugoto", level: "A1" };

/** The three traced books and their chapters, index ready. */
export function tracedIndex(extra: NoteInput[] = []): IndexStore {
	const store = createIndexStore({ classify: classifier({ tagRoot: R, folders: { ...defaultData().settings.folders, templates: "Templates" } }), propWhitelist: WHITELIST });
	const notes = [
		bookNote(GENKI),
		chapterNote("GenSV1", 0, "GenSV1C00", "Introduction"),
		bookNote(MSA1),
		chapterNote("MSA1", 1, "MSA1C01", "Kotoba"),
		chapterNote("MSA1", 2, "MSA1C02", "Watashi"),
		bookNote(MWA1),
		chapterNote("MWA1", 1, "MWA1C01", "Hajimemashite"),
		chapterNote("MWA1", "2", "MWA1C02", "Kazoku"),
		...extra,
	];
	for (const n of notes) store.upsert(n);
	store.markReady();
	return store;
}

/** The book context the form gets for `summary`, as the view builds it. */
export function contextOf(summary: NoteSummary): ContextNote {
	return {
		path: summary.path,
		kind: "book",
		bookCode: String(summary.props[PROP.bookCode]),
		title: summary.title,
		tags: summary.tags,
		props: summary.props,
	};
}

interface FormOptions {
	index?: IndexReader;
	context?: ContextNote | null;
	values?: Record<string, Value | undefined>;
	mode?: FormMode;
}

/** A form store for `kind` over the traced index (or `opts.index`), with a manual clock. */
export function formFor(kind: NoteKind, settings: Settings, opts: FormOptions = {}): FormStore {
	const values = { ...contextPrefill(opts.context ?? null), ...opts.values };
	return createFormStore({
		mode: opts.mode ?? "create",
		fields: kind.fields,
		settings,
		ports: portsFor(settings),
		index: opts.index ?? tracedIndex(),
		context: opts.context ?? null,
		values,
		schedule: manualClock().schedule,
	});
}

/** The field `id` of `kind`; fails the test when missing. */
export function fieldOf(kind: NoteKind, id: string): FieldDef {
	const f = kind.fields.find((x) => x.id === id);
	if (f === undefined) throw new Error(`no field ${id}`);
	return f;
}

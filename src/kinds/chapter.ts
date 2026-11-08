/**
 * Chapter kind (PRD AC-6.4, AC-6.5, AC-6.7; SDD "Chapter numbering"). Created
 * from its book only: the number defaults to max existing + 1 (else the
 * book's `next_chapter`), an existing number is a warning, the note is named
 * `<code>C<NN> - <title>` and `afterCreate` moves the book's `next_chapter`.
 */

import { chapterCode, chapterTitle, nextChapterAfterCreate, nextChapterDefault } from "../core/codes";
import { HANDSOFF_TAG, PROP, bookTag, chapterTag, kindTag } from "../core/schema";
import type { Settings } from "../core/settings";
import { nk, tagKey } from "../core/text";
import type { ContextNote, DupKey, FieldDef, FormState, FrontmatterPatch, IndexReader, NoteSummary, Problem, Value } from "../core/types";
import { bookSubFolder, folderPath } from "./book";
import { TITLE_FIELD, descriptionField, textValue, titleField } from "./shared";
import type { NoteKind } from "./types";

type Values = Readonly<Record<string, Value | undefined>>;

export const CHAPTER_PREVIEW_FIELD = "preview";
const WHOLE_NUMBER = /^\d+$/;
const NUMBER_PROBLEM: Problem = { code: "number", message: "Enter a whole number, 0 or more.", severity: "error" };
const CONTEXT_PROBLEM: Problem = { code: "context", message: "Create a chapter from its book.", severity: "error" };

/** A chapter number from form input or a stored value: a whole number ≥ 0, else null. */
export function parseChapterNo(v: unknown): number | null {
	if (typeof v === "number") return Number.isInteger(v) && v >= 0 ? v : null;
	if (typeof v !== "string" || !WHOLE_NUMBER.test(v.trim())) return null;
	return Number(v.trim());
}

function bookContextOf(s: { context: ContextNote | null }): ContextNote | null {
	return s.context?.kind === "book" ? s.context : null;
}

/** The book's index entry, or a stand-in built from the context while it is not indexed. */
function bookSummary(ctx: ContextNote, ix: IndexReader): NoteSummary {
	const indexed = ix.bookByCode(ctx.bookCode);
	if (indexed !== undefined) return indexed;
	return { path: ctx.path, kind: "book", title: ctx.title, mtime: 0, handsoff: false, tags: ctx.tags, aliases: [], props: ctx.props };
}

function defaultNumber(s: FormState, ix: IndexReader): number | undefined {
	const ctx = bookContextOf(s);
	return ctx === null ? undefined : nextChapterDefault(bookSummary(ctx, ix), ix.chaptersOf(ctx.bookCode));
}

function existingChapter(bookCode: string, n: number, ix: IndexReader): NoteSummary | undefined {
	const byNumber = ix.chaptersOf(bookCode).find((c) => parseChapterNo(c.props[PROP.chapterNo]) === n);
	return byNumber ?? ix.chapterByCode(chapterCode(bookCode, n));
}

function numberProblem(v: Value | undefined, s: FormState, ix: IndexReader): Problem | null {
	const n = parseChapterNo(v);
	if (n === null) return NUMBER_PROBLEM;
	const ctx = bookContextOf(s);
	const hit = ctx === null ? undefined : existingChapter(ctx.bookCode, n, ix);
	if (hit === undefined) return null;
	return { code: "chapter-exists", message: `Chapter ${n} already exists in this book (${hit.title}).`, severity: "warning" };
}

function bookField(): FieldDef {
	return {
		id: PROP.bookCode,
		label: "Book",
		type: "readonly",
		modes: ["create", "edit"],
		group: "main",
		compute: (s) => {
			const ctx = bookContextOf(s);
			return ctx === null ? "" : `${ctx.title} · ${ctx.bookCode}`;
		},
		validate: (_v, s) => (s.mode === "create" && bookContextOf(s) === null ? CONTEXT_PROBLEM : null),
		out: { property: PROP.bookCode, placeholder: PROP.bookCode },
	};
}

function numberField(): FieldDef {
	return {
		id: PROP.chapterNo,
		label: "Number",
		help: "Next free number in this book.",
		type: "text",
		modes: ["create"],
		group: "main",
		required: () => true,
		derive: { deps: [PROP.bookCode], sync: (s, _settings, ix) => defaultNumber(s, ix) },
		validate: numberProblem,
		out: { property: PROP.chapterNo, placeholder: PROP.chapterNo },
	};
}

/** Book code and number of complete values, else null. */
function codeParts(v: Values): { code: string; n: number } | null {
	const code = textValue(v[PROP.bookCode]);
	const n = parseChapterNo(v[PROP.chapterNo]);
	return code === "" || n === null ? null : { code, n };
}

function fileName(v: Values): string {
	const parts = codeParts(v);
	const title = textValue(v[TITLE_FIELD]);
	return parts === null || title === "" ? "" : chapterTitle(parts.code, parts.n, title);
}

function subFolder(ctx: ContextNote | null, settings: Settings): string {
	return ctx === null ? "" : bookSubFolder(ctx.props, settings);
}

function previewField(): FieldDef {
	return {
		id: CHAPTER_PREVIEW_FIELD,
		label: "Preview",
		type: "readonly",
		modes: ["create"],
		group: "main",
		compute: (s, settings) => folderPath(settings.folders.books, subFolder(s.context, settings)) + previewName(s.values),
	};
}

function previewName(v: Values): string {
	const name = fileName(v);
	return name === "" ? "" : `${name}.md`;
}

function kindTags(v: Values, root: string): string[] {
	const tags = [kindTag(root, "chapter")];
	const code = textValue(v[PROP.bookCode]);
	if (code !== "") tags.push(bookTag(root, code));
	const parts = codeParts(v);
	if (parts !== null) tags.push(chapterTag(root, chapterCode(parts.code, parts.n)));
	return tags;
}

function duplicateKeys(v: Values): DupKey[] {
	const parts = codeParts(v);
	if (parts === null) return [];
	const keys: DupKey[] = [];
	const name = fileName(v);
	if (name !== "") keys.push({ space: "name", value: name, kinds: ["chapter"] });
	keys.push({ space: "chapterCode", value: chapterCode(parts.code, parts.n), kinds: ["chapter"] });
	return keys;
}

function computed(v: Values, ctx: ContextNote | null): Record<string, Value> {
	const parts = codeParts(v);
	if (parts === null) return {};
	const out: Record<string, Value> = { [PROP.chapterCode]: chapterCode(parts.code, parts.n), [PROP.chapterNo]: parts.n };
	if (ctx !== null) out[PROP.book] = `[[${ctx.title}]]`;
	return out;
}

function isHandsoffTag(tag: string): boolean {
	return tagKey(tag) === nk(HANDSOFF_TAG);
}

/** The book's `next_chapter` after the chapter exists; null for a handsoff book (AC-10.9). */
function nextChapterPatch(values: Values, ctx: ContextNote | null, ix: IndexReader): FrontmatterPatch | null {
	const n = parseChapterNo(values[PROP.chapterNo]);
	if (ctx === null || ctx.kind !== "book" || n === null) return null;
	const book = bookSummary(ctx, ix);
	if (book.handsoff || ctx.tags.some(isHandsoffTag)) return null;
	const next = nextChapterAfterCreate(ix.chaptersOf(ctx.bookCode), n);
	// Re-checked at write time: the book may turn handsoff between opening the form and Create.
	return { path: book.path, set: { [PROP.nextChapter]: next }, skipIfHandsoff: true };
}

export function chapterKind(settings: Settings): NoteKind {
	return {
		id: "chapter",
		label: "Chapter",
		icon: "bookmark",
		fields: [bookField(), numberField(), titleField(), descriptionField(settings), previewField()],
		kindTags,
		folder: { role: "books", sub: (_v, ctx, s) => subFolder(ctx, s) },
		filename: fileName,
		context: { inherit: false, require: "book", copyBanner: true },
		duplicate: duplicateKeys,
		computed,
		hooks: { afterCreate: (created, ctx, ix) => nextChapterPatch(created.values, ctx, ix) },
	};
}

/**
 * Exercise kind (PRD AC-6.6, AC-6.7; SDD exercise row). Book and chapter are
 * chosen in the form (pre-filled from a context); the chapter list holds only
 * chapters of the chosen book. Hidden derived fields carry the chapter link
 * and the book's folder, both read from the index.
 */

import { CHAPTER_CODE_PATTERN, chapterCode } from "../core/codes";
import { isEmptyValue } from "../core/form/store";
import { PROP, bookTag, chapterTag, kindTag } from "../core/schema";
import type { Settings } from "../core/settings";
import { nk } from "../core/text";
import type { DupKey, FieldDef, FormState, IndexReader, NoteSummary, Problem } from "../core/types";
import { bookSubFolder, folderPath } from "./book";
import { PREVIEW_FIELD, TITLE_FIELD, descriptionField, nameKey, textValue, titleAfterCode, titleField } from "./shared";
import type { NoteKind, Values } from "./types";

export const BOOK_FOLDER_FIELD = "book_folder";
const BOOK_PROBLEM: Problem = { code: "book", message: "Choose an existing book.", severity: "error" };

function chapterOfBook(s: { values: Values }, ix: IndexReader): NoteSummary | undefined {
	const chapter = ix.chapterByCode(textValue(s.values[PROP.chapterCode]));
	const book = nk(textValue(s.values[PROP.bookCode]));
	return chapter !== undefined && nk(textValue(chapter.props[PROP.bookCode])) === book ? chapter : undefined;
}

function codesOf(notes: readonly NoteSummary[], prop: string): string[] {
	return notes.map((n) => textValue(n.props[prop])).filter((c) => c !== "");
}

function bookField(): FieldDef {
	return {
		id: PROP.bookCode,
		label: "Book",
		type: "combobox",
		allowNew: false,
		suggest: (_s, ix) => codesOf(ix.byKind("book"), PROP.bookCode).sort((a, b) => a.localeCompare(b)),
		display: (code, ix) => {
			const book = ix.bookByCode(code);
			return book === undefined ? code : `${book.title} · ${code}`;
		},
		modes: ["create", "edit"],
		group: "main",
		required: () => true,
		validate: (v, _s, ix) => (isEmptyValue(v) || ix.bookByCode(textValue(v)) !== undefined ? null : BOOK_PROBLEM),
		out: { property: PROP.bookCode, placeholder: PROP.bookCode },
	};
}

function chapterProblem(s: FormState, ix: IndexReader): Problem | null {
	const chapter = chapterOfBook(s, ix);
	if (chapter === undefined) return { code: "chapter", message: `Choose a chapter of ${textValue(s.values[PROP.bookCode])}.`, severity: "error" };
	return chapterCodeProblem(chapter);
}

/**
 * The exercise copies the chapter's stored code, which the template rules
 * check (CHAPTER_CODE_PATTERN); a code Manabi did not write (edited by
 * hand) is named here, at the field, instead of failing as a template error.
 */
function chapterCodeProblem(chapter: NoteSummary): Problem | null {
	const code = textValue(chapter.props[PROP.chapterCode]);
	if (CHAPTER_CODE_PATTERN.test(code)) return null;
	const no = Number(chapter.props[PROP.chapterNo]);
	const like = chapterCode(textValue(chapter.props[PROP.bookCode]), Number.isInteger(no) && no > 0 ? no : 1);
	return { code: "chapter-code", message: `The chapter code ${code} of ${chapter.title} is not valid (like ${like}); correct ${PROP.chapterCode} in the chapter note.`, severity: "error" };
}

function chapterField(): FieldDef {
	return {
		id: PROP.chapterCode,
		label: "Chapter",
		help: "Only chapters of the chosen book.",
		type: "combobox",
		allowNew: false,
		suggest: (s, ix) => codesOf(ix.chaptersOf(textValue(s.values[PROP.bookCode])), PROP.chapterCode),
		display: (code, ix) => ix.chapterByCode(code)?.title ?? code,
		modes: ["create", "edit"],
		group: "main",
		required: () => true,
		validate: (v, s, ix) => (isEmptyValue(v) ? null : chapterProblem(s, ix)),
		out: { property: PROP.chapterCode, placeholder: PROP.chapterCode },
	};
}

function hidden(id: string, label: string, derive: NonNullable<FieldDef["derive"]>, written: boolean): FieldDef {
	const out = written ? { out: { property: id, placeholder: id } } : {};
	return { id, label, type: "text", modes: ["create", "edit"], group: "main", visible: () => false, derive, ...out };
}

/** `chapter`: link to the chosen chapter note. */
function chapterLinkField(): FieldDef {
	const sync = (s: FormState, _settings: Settings, ix: IndexReader) => {
		const chapter = chapterOfBook(s, ix);
		return chapter === undefined ? undefined : `[[${chapter.title}]]`;
	};
	return hidden(PROP.chapter, "Chapter link", { deps: [PROP.bookCode, PROP.chapterCode], sync }, true);
}

/** The chosen book's folder below the exercises folder; not written to the note. */
function bookFolderField(): FieldDef {
	const sync = (s: FormState, settings: Settings, ix: IndexReader) => {
		const book = ix.bookByCode(textValue(s.values[PROP.bookCode]));
		return book === undefined ? undefined : bookSubFolder(book.props, settings);
	};
	return hidden(BOOK_FOLDER_FIELD, "Book folder", { deps: [PROP.bookCode], sync }, false);
}

function fileName(v: Values): string {
	const chapter = textValue(v[PROP.chapterCode]);
	const title = textValue(v[TITLE_FIELD]);
	return chapter === "" || title === "" ? "" : `${chapter} - ${title}`;
}

/** The title of a `<chapter code> - <title>` exercise file (#18). */
function fromFile(basename: string, fm: Readonly<Record<string, unknown>>): Values {
	return { [TITLE_FIELD]: titleAfterCode(basename, textValue(fm[PROP.chapterCode])) };
}

function previewField(): FieldDef {
	return {
		id: PREVIEW_FIELD,
		label: "Preview",
		type: "readonly",
		modes: ["create"],
		group: "main",
		compute: (s, settings) => {
			const name = fileName(s.values);
			return folderPath(settings.folders.exercises, textValue(s.values[BOOK_FOLDER_FIELD])) + (name === "" ? "" : `${name}.md`);
		},
	};
}

function kindTags(v: Values, root: string): string[] {
	const tags = [kindTag(root, "exercise")];
	const book = textValue(v[PROP.bookCode]);
	const chapter = textValue(v[PROP.chapterCode]);
	if (book !== "") tags.push(bookTag(root, book));
	if (chapter !== "") tags.push(chapterTag(root, chapter));
	return tags;
}

function duplicateKeys(v: Values): DupKey[] {
	return nameKey(fileName(v), "exercise");
}

export function exerciseKind(settings: Settings): NoteKind {
	return {
		id: "exercise",
		label: "Exercise",
		icon: "pencil",
		fields: [
			bookField(),
			chapterField(),
			titleField(),
			descriptionField(settings, { group: "advanced" }),
			chapterLinkField(),
			bookFolderField(),
			previewField(),
		],
		kindTags,
		folder: { role: "exercises", sub: (v) => textValue(v[BOOK_FOLDER_FIELD]) },
		filename: fileName,
		fromFile,
		context: { inherit: false, copyBookProperties: true },
		duplicate: duplicateKeys,
	};
}

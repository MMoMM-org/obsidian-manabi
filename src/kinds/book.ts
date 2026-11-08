/**
 * Book kind (PRD Feature 6: AC-6.1 to AC-6.3; SDD book row, "Chapter
 * numbering" book code). Family and level are comboboxes over the existing
 * books; the code is proposed free at once and a taken manual code is an
 * error at the field. Also holds the book helpers chapter and exercise share.
 */

import { isEmptyValue } from "../core/form/store";
import { proposeBookCode, renderFolderPattern, validateBookCode, type CodeResult } from "../core/codes";
import { BOOK_TYPES, PROP, bookTag, kindTag, type BookType } from "../core/schema";
import type { Settings } from "../core/settings";
import { nk } from "../core/text";
import type { DupKey, FieldDef, FormState, IndexReader, NoteSummary, Problem, Value } from "../core/types";
import { TITLE_FIELD, descriptionField, titleField } from "./shared";
import type { NoteKind } from "./types";

type Values = Readonly<Record<string, Value | undefined>>;

export const BOOK_PREVIEW_FIELD = "preview";
const BOTH: FieldDef["modes"] = ["create", "edit"];
const FIRST_CHAPTER = 1;
const TYPE_LABELS: Record<BookType, string> = { study: "Study", work: "Work", utility: "Utility" };

/** A non-blank string value, else "". */
export function str(v: unknown): string {
	return typeof v === "string" ? v.trim() : "";
}

function isBookType(v: unknown): v is BookType {
	return (BOOK_TYPES as readonly unknown[]).includes(v);
}

/** Display label of a stored book type; unknown values stay as written. */
function typeLabel(v: unknown): string {
	return isBookType(v) ? TYPE_LABELS[v] : str(v);
}

/** The book's folder below the books folder from its properties; "" when the pattern cannot be rendered. */
export function bookSubFolder(props: Readonly<Record<string, unknown>>, settings: Pick<Settings, "bookFolderPattern">): string {
	const result = renderFolderPattern(settings.bookFolderPattern, {
		family: str(props[PROP.bookFamily]),
		level: str(props[PROP.bookLevel]),
		type: typeLabel(props[PROP.bookType]),
		code: str(props[PROP.bookCode]),
		name: str(props[PROP.bookName]),
	});
	return result.ok ? result.value : "";
}

/** `<root>/<sub>/`, or `<root>/` without a sub-folder. */
export function folderPath(root: string, sub: string): string {
	return sub === "" ? `${root}/` : `${root}/${sub}/`;
}

function sorted(values: Iterable<string>): string[] {
	return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function propValues(books: readonly NoteSummary[], prop: string): string[] {
	return sorted(books.map((b) => str(b.props[prop])).filter((v) => v !== ""));
}

function levelsFor(s: FormState, ix: IndexReader): string[] {
	const books = ix.byKind("book");
	const family = nk(str(s.values[PROP.bookFamily]));
	const same = books.filter((b) => nk(str(b.props[PROP.bookFamily])) === family);
	return propValues(same.length > 0 ? same : books, PROP.bookLevel);
}

function comboField(id: string, label: string, help: string, suggest: (s: FormState, ix: IndexReader) => string[]): FieldDef {
	return { id, label, help, type: "combobox", allowNew: true, suggest, modes: BOTH, group: "main", out: { property: id, placeholder: id } };
}

function typeField(): FieldDef {
	return {
		id: PROP.bookType,
		label: "Type",
		type: "segmented",
		options: BOOK_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] })),
		modes: BOTH,
		group: "main",
		required: () => true,
		derive: { deps: [], sync: () => BOOK_TYPES[0] },
		out: { property: PROP.bookType, placeholder: PROP.bookType },
	};
}

function existingCodes(ix: IndexReader): string[] {
	return ix.byKind("book").map((b) => str(b.props[PROP.bookCode]));
}

function proposeCode(s: FormState, ix: IndexReader): string | undefined {
	const family = str(s.values[PROP.bookFamily]);
	const level = str(s.values[PROP.bookLevel]);
	if (family === "" && level === "") return undefined;
	const raw = s.values[PROP.bookType];
	const type = isBookType(raw) ? raw : BOOK_TYPES[0];
	return proposeBookCode({ family, type, level }, existingCodes(ix));
}

function codeProblem(code: string, result: CodeResult, ix: IndexReader): Problem | null {
	if (result.ok) return null;
	if (result.reason === "pattern") return { code: "pattern", message: "Use 2 to 16 letters or digits.", severity: "error" };
	const owner = ix.bookByCode(code)?.title ?? code;
	return { code: "duplicate", message: `The code ${code} is already used by “${owner}”. Choose another code.`, severity: "error" };
}

function codeField(): FieldDef {
	return {
		id: PROP.bookCode,
		label: "Book code",
		help: "Proposed from family, type and level. You can type your own.",
		type: "text",
		modes: ["create"],
		group: "main",
		required: () => true,
		derive: { deps: [PROP.bookFamily, PROP.bookType, PROP.bookLevel], sync: (s, _settings, ix) => proposeCode(s, ix) },
		validate: (v, _s, ix) => (isEmptyValue(v) ? null : codeProblem(str(v), validateBookCode(str(v), existingCodes(ix)), ix)),
		out: { property: PROP.bookCode, placeholder: PROP.bookCode },
	};
}

/** Hidden: a new book starts at chapter 1; chapters keep it current (AC-6.4). */
function nextChapterField(): FieldDef {
	return {
		id: PROP.nextChapter,
		label: "Next chapter",
		type: "text",
		modes: ["create"],
		group: "main",
		visible: () => false,
		derive: { deps: [], sync: () => FIRST_CHAPTER },
		out: { property: PROP.nextChapter, placeholder: PROP.nextChapter },
	};
}

function subFolder(v: Values, settings: Settings): string {
	return bookSubFolder({ ...v, [PROP.bookName]: v[TITLE_FIELD] }, settings);
}

function previewField(): FieldDef {
	return {
		id: BOOK_PREVIEW_FIELD,
		label: "Preview",
		type: "readonly",
		modes: ["create"],
		group: "main",
		compute: (s, settings) =>
			`Title ${str(s.values[TITLE_FIELD])} · Folder ${folderPath(settings.folders.books, subFolder(s.values, settings))}`,
	};
}

function duplicateKeys(v: Values): DupKey[] {
	const keys: DupKey[] = [];
	const name = str(v[TITLE_FIELD]);
	const code = str(v[PROP.bookCode]);
	if (name !== "") keys.push({ space: "name", value: name, kinds: ["book"] });
	if (code !== "") keys.push({ space: "bookCode", value: code, kinds: ["book"] });
	return keys;
}

export function bookKind(settings: Settings): NoteKind {
	return {
		id: "book",
		label: "Book",
		icon: "book",
		fields: [
			titleField({ label: "Name" }),
			typeField(),
			comboField(PROP.bookFamily, "Family", "Choose an existing family or type a new one.", (_s, ix) =>
				propValues(ix.byKind("book"), PROP.bookFamily),
			),
			comboField(PROP.bookLevel, "Level", "Choose an existing level or type a new one.", levelsFor),
			codeField(),
			descriptionField(settings),
			nextChapterField(),
			previewField(),
		],
		kindTags: (v, root) => {
			const code = str(v[PROP.bookCode]);
			return code === "" ? [kindTag(root, "book")] : [kindTag(root, "book"), bookTag(root, code)];
		},
		folder: { role: "books", sub: (v, _ctx, s) => subFolder(v, s) },
		filename: (v) => str(v[TITLE_FIELD]),
		context: { inherit: false },
		duplicate: duplicateKeys,
		computed: (v): Record<string, Value> => {
			const name = str(v[TITLE_FIELD]);
			return name === "" ? {} : { [PROP.bookName]: name };
		},
	};
}

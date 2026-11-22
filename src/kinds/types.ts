/**
 * Declarative note kinds (SDD "Internal API Changes", ADR-1): a kind is data
 * interpreted by generic services. Field and value types come from
 * `core/types.ts`; this file adds only FormSpec and NoteKind.
 */

import type { FolderRole, Settings } from "../core/settings";
import type {
	ContextNote,
	CreatedNote,
	DupKey,
	FieldDef,
	FormState,
	FrontmatterPatch,
	IndexReader,
	KindId,
	KindRequest,
	Prompt,
	Value,
} from "../core/types";

/** Form values as kinds read them; never mutated. */
export type Values = Readonly<Record<string, Value | undefined>>;

export interface FormSpec {
	id: string;
	fields: FieldDef[];
	dynamicFields?: (s: FormState, ix: IndexReader) => FieldDef[];
}

export interface NoteKind extends FormSpec {
	id: KindId;
	label: string;
	icon: string;
	kindTags: (v: Values, root: string) => string[];
	folder: { role: FolderRole; sub?: (v: Values, ctx: ContextNote | null, settings: Settings) => string };
	filename: (v: Values) => string;
	/**
	 * Edit form values the file name holds beyond the title (#18): the title
	 * without the name's code prefix, and stored parts of the name the form
	 * does not edit (chapter_no). Absent: the file name is the title.
	 */
	fromFile?: (basename: string, frontmatter: Readonly<Record<string, unknown>>) => Values;
	context: { inherit: boolean; require?: "book" | "chapter"; copyBookProperties?: boolean };
	duplicate: (v: Values) => DupKey[];
	flashcard?: (v: Values, settings: Settings) => { front: string; back: string } | null;
	/** Typed or derived properties; a key here wins over a field's `out.property` (strokes, chapter_no as numbers). */
	computed?: (v: Values, ctx: ContextNote | null) => Record<string, Value>;
	hooks?: {
		/** vocab → ticked kanji notes. */
		companions?: (s: FormState, ix: IndexReader) => KindRequest[];
		/** chapter → book.next_chapter; `ix` gives the book's existing chapters. */
		afterCreate?: (created: CreatedNote, ctx: ContextNote | null, ix: IndexReader) => FrontmatterPatch | null;
		onChange?: (field: string, prev: Value | undefined, next: Value | undefined, s: FormState) => Prompt | null;
	};
}

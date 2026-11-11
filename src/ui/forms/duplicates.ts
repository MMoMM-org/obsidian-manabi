/**
 * Advisory duplicate check and the planned save path of a create form
 * (PRD AC-2.5, AC-2.6, AC-4.3, AC-6.5; SDD Error Handling "Duplicate").
 * The binding check is NoteCreator's preflight; this only informs the form.
 * Book and collection codes are checked by their field validators, so they
 * give no banner here. Nothing is reported while the index builds.
 */

import { joinPath } from "../../core/plan";
import { PROP } from "../../core/schema";
import { firstFreeName, nk, sanitizeFileName } from "../../core/text";
import type { ContextNote, DupKey, IndexReader, NoteSummary } from "../../core/types";
import type { NoteKind, Values } from "../../kinds/types";
import type { FolderRoles } from "../../services/FolderRoles";

export interface DuplicateHit {
	key: DupKey;
	notes: NoteSummary[];
}

export interface DuplicateNotice {
	message: string;
	existing: NoteSummary;
	/** False for a kanji character: only "Open existing" (AC-4.3). */
	createAnyway: boolean;
	/** Changes when the duplicate does; an acknowledgement holds only for one signature. */
	signature: string;
}

/** Order of the spaces the banner reports first. */
const SPACE_ORDER: ReadonlyArray<DupKey["space"]> = ["chapterCode", "char", "name"];

function lookup(key: DupKey, ix: IndexReader): NoteSummary[] {
	if (key.space === "name" || key.space === "char") return ix.findByName(key.value, key.kinds);
	if (key.space === "chapterCode") {
		const chapter = ix.chapterByCode(key.value);
		return chapter === undefined ? [] : [chapter];
	}
	return [];
}

export function findDuplicates(kind: NoteKind, values: Values, ix: IndexReader): DuplicateHit[] {
	if (ix.state !== "ready") return [];
	return kind
		.duplicate(values)
		.map((key) => ({ key, notes: lookup(key, ix) }))
		.filter((hit) => hit.notes.length > 0)
		.sort((a, b) => SPACE_ORDER.indexOf(a.key.space) - SPACE_ORDER.indexOf(b.key.space));
}

function nameMessage(kind: NoteKind, value: string, existing: NoteSummary): string {
	const label = kind.label.toLowerCase();
	if (nk(existing.title) === nk(value)) return `A ${label} note “${existing.title}” already exists.`;
	return `A ${label} note “${existing.title}” already exists (matched by alias “${value}”).`;
}

function message(kind: NoteKind, hit: DuplicateHit, values: Values, existing: NoteSummary): string {
	switch (hit.key.space) {
		case "char":
			return `A kanji note for ${hit.key.value} already exists.`;
		case "chapterCode":
			return `Chapter ${String(values[PROP.chapterNo] ?? "").trim()} already exists in this book (${existing.title}). Create a second one anyway?`;
		default:
			return nameMessage(kind, hit.key.value, existing);
	}
}

export function duplicateNotice(kind: NoteKind, values: Values, hits: DuplicateHit[]): DuplicateNotice | null {
	const hit = hits[0];
	const existing = hit?.notes[0];
	if (hit === undefined || existing === undefined) return null;
	return {
		message: message(kind, hit, values, existing),
		existing,
		createAnyway: hit.key.space !== "char",
		signature: JSON.stringify(hits.map((h) => [h.key.space, h.key.value, h.notes.map((n) => n.path)])),
	};
}

export interface PlannedPath {
	/** Folder of the role, "" for the vault root; null when the folder settings are invalid. */
	folder: string | null;
	/** Sanitised file name without `.md`, numbered on a path collision; null while there is none. */
	name: string | null;
	/** Why no folder could be resolved. */
	error: string | null;
}

/** Where the note would be saved (AC-2.5, AC-2.9), mirroring NoteCreator's naming. */
export function plannedPath(kind: NoteKind, values: Values, ctx: ContextNote | null, folders: Pick<FolderRoles, "resolve" | "findEntry">): PlannedPath {
	const folder = folders.resolve(kind, values, ctx);
	if (!folder.ok) return { folder: null, name: null, error: folder.error.message };
	const clean = sanitizeFileName(kind.filename(values));
	if (!clean.ok) return { folder: folder.value, name: null, error: null };
	const taken = (name: string) => folders.findEntry(joinPath(folder.value, `${name}.md`)) !== null;
	return { folder: folder.value, name: taken(clean.value) ? firstFreeName(clean.value, taken) : clean.value, error: null };
}

export function plannedPathText(p: PlannedPath): string {
	const name = p.name === null ? "…" : `${p.name}.md`;
	return p.folder === null || p.folder === "" ? name : `${p.folder}/${name}`;
}

/**
 * "“/” is not allowed in file names; the note will be saved as X.md" while
 * the title changes when sanitised (AC-2.5); null when it does not.
 */
export function sanitisedNameNote(raw: string): string | null {
	const typed = raw.trim();
	const clean = sanitizeFileName(typed);
	if (typed === "" || (clean.ok && clean.value === typed)) return null;
	if (!clean.ok) return "Nothing is left of this title after removing characters not allowed in file names.";
	const kept = new Set(clean.value);
	const removed = [...new Set(typed)].filter((ch) => !kept.has(ch) && ch.trim() !== "");
	const what = removed.length === 0 ? "This title is changed for the file name" : `${removed.map((c) => `“${c}”`).join(", ")} ${removed.length === 1 ? "is" : "are"} not allowed in file names`;
	return `${what}; the note will be saved as ${clean.value}.md`;
}

/**
 * Own-note kind (PRD AC-5.3, AC-5.4; SDD Data Storage Changes, note row).
 * The personal tag is a combobox over the existing `R/note/<sub>` tags that
 * also takes new text; `exercise` is reserved. The `folder` field holds the
 * vault folder the note is created in (e.g. from "New Manabi note here"):
 * inside a sub-folder of the notes folder the note is saved there and gets
 * `R/note/<slug of the first sub-folder>`.
 */

import { renderFolderPattern } from "../core/codes";
import { RESERVED_NOTE_SUBTAGS, noteTag, slug } from "../core/schema";
import type { Settings } from "../core/settings";
import { nfc, nk, tagKey } from "../core/text";
import type { FieldDef, FormState, IndexReader, Problem, Value } from "../core/types";
import { descriptionField, nameDuplicate, titleField, titleOf } from "./shared";
import type { NoteKind, Values } from "./types";

export const NOTE_SUBTAG_FIELD = "subtag";
export const NOTE_FOLDER_FIELD = "folder";

const RESERVED: ReadonlySet<string> = new Set(RESERVED_NOTE_SUBTAGS);
const TRAILING_SLASHES = /\/+$/;
const BELOW_FIRST_SEGMENT = /\/.*$/su;

/** Untrimmed on purpose: paths and slugs are cleaned by their own rules. */
function rawText(v: Value | undefined): string {
	return typeof v === "string" ? v : "";
}

/** A sub-tag slug that can be written, or null (empty or reserved). */
function usableSlug(raw: string): string | null {
	const s = slug(raw);
	return s === "" || RESERVED.has(s) ? null : s;
}

function cleanPath(path: string): string {
	return nfc(path).trim().replace(TRAILING_SLASHES, "");
}

/** The folder path below the notes folder, or null when `folder` is not strictly inside it. */
function relativeToNotes(folder: string, notes: string): string | null {
	const path = cleanPath(folder);
	const base = cleanPath(notes);
	let relative = path;
	if (base !== "") relative = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : "";
	return relative === "" ? null : relative;
}

function subPath(v: Values, notes: string): string {
	const relative = relativeToNotes(rawText(v[NOTE_FOLDER_FIELD]), notes);
	if (relative === null) return "";
	const rendered = renderFolderPattern(relative, {});
	return rendered.ok ? rendered.value : "";
}

function folderTag(v: Values, notes: string): string | null {
	const relative = relativeToNotes(rawText(v[NOTE_FOLDER_FIELD]), notes);
	return relative === null ? null : usableSlug(relative.replace(BELOW_FIRST_SEGMENT, ""));
}

function tagsOf(v: Values, root: string, notes: string): string[] {
	const subs = [usableSlug(rawText(v[NOTE_SUBTAG_FIELD])), folderTag(v, notes)].filter((s): s is string => s !== null);
	if (subs.length === 0) return [noteTag(root)];
	return [...new Set(subs.map((s) => noteTag(root, s)))];
}

/** Existing personal sub-tags under `root`: one segment, writable, matching `query`, sorted. */
function existingSubtags(ix: IndexReader, root: string, query: string): string[] {
	const prefix = nk(`${noteTag(root)}/`);
	// Compare as written back: "Counting Rules" finds counting-rules.
	const wanted = slug(query) || nk(query);
	const found = new Set<string>();
	for (const note of ix.byKind("note")) {
		for (const tag of note.tags) {
			const key = tagKey(tag);
			if (!key.startsWith(prefix)) continue;
			const sub = key.slice(prefix.length);
			if (usableSlug(sub) === sub && sub.includes(wanted)) found.add(sub);
		}
	}
	return [...found].sort();
}

function validateSubtag(v: Value | undefined): Problem | null {
	const raw = rawText(v);
	const s = slug(raw);
	if (RESERVED.has(s)) {
		return { code: "note-subtag-reserved", message: `“${s}” is reserved for exercises; choose another tag.`, severity: "error" };
	}
	if (raw.trim() !== "" && s === "") {
		return { code: "note-subtag-invalid", message: "Enter a tag name with letters or digits.", severity: "error" };
	}
	return null;
}

function subtagField(root: string): FieldDef {
	return {
		id: NOTE_SUBTAG_FIELD,
		label: "Personal tag",
		help: "Suggests existing personal tags as you type; Enter on the last row creates a new one.",
		type: "combobox",
		allowNew: true,
		modes: ["create"],
		group: "main",
		suggest: (s, ix) => existingSubtags(ix, root, rawText(s.values[NOTE_SUBTAG_FIELD])),
		newLabel: (value) => `Create new tag “${noteTag(root, slug(value))}”`,
		validate: validateSubtag,
	};
}

function validateFolder(v: Value | undefined, notes: string): Problem | null {
	const relative = relativeToNotes(rawText(v), notes);
	if (relative === null || renderFolderPattern(relative, {}).ok) return null;
	return {
		code: "path-invalid",
		message: "This folder cannot be used: folder names must not be empty, “.” or “..”.",
		severity: "error",
	};
}

function folderField(notes: string): FieldDef {
	const current = (s: FormState): string => rawText(s.values[NOTE_FOLDER_FIELD]);
	return {
		id: NOTE_FOLDER_FIELD,
		label: "Folder",
		type: "readonly",
		modes: ["create"],
		group: "main",
		visible: (s) => current(s).trim() !== "",
		validate: (v) => validateFolder(v, notes),
		compute: current,
	};
}

export function noteKind(settings: Settings): NoteKind {
	const notes = settings.folders.notes;
	return {
		id: "note",
		label: "Note",
		icon: "sticky-note",
		fields: [titleField(), subtagField(settings.tagRoot), descriptionField(settings), folderField(notes)],
		kindTags: (v, root) => tagsOf(v, root, notes),
		folder: { role: "notes", sub: (v, _ctx, s) => subPath(v, s.folders.notes) },
		filename: titleOf,
		context: { inherit: true },
		duplicate: (v) => nameDuplicate(v, "note"),
	};
}

/**
 * `manabi-chapter-notes` (mockups/index.html: Chapter note; PRD AC-13.2,
 * AC-13.3, AC-13.5): notes tagged exactly `R/chapter/<code>`, grouped by
 * kind. Names a missing book and every note the chapter links to that no
 * longer exists, and still lists the rest.
 */

import { TFile, type Component } from "obsidian";
import { PROP, chapterTag } from "../../core/schema";
import type { IndexChange, KindId, NoteSummary } from "../../core/types";
import { changedNotes, type BlockDef, type BlockView } from "./block";
import { byTitle, cappedList, hasTag, noteRow, renderEmpty, renderMissing, renderNotice, requiredProp, sameCode, studyDetails } from "./shared";

const GROUPS: ReadonlyArray<readonly [KindId, string]> = [
	["vocab", "Vocab"],
	["kanji", "Kanji"],
	["grammar", "Grammar"],
	["collection", "Collections"],
	["note", "Notes"],
	["exercise", "Exercises"],
];

interface Chapter {
	note: NoteSummary;
	code: string;
	tag: string;
	bookCode: string;
}

function chapterOf(view: BlockView): Chapter | null {
	const note = view.host();
	if (note?.kind !== "chapter") return null;
	const code = requiredProp(note, PROP.chapterCode);
	return { note, code, tag: chapterTag(view.deps.settings().tagRoot, code), bookCode: requiredProp(note, PROP.bookCode) };
}

function renderGroups(view: BlockView, notes: readonly NoteSummary[]): void {
	for (const [kind, label] of GROUPS) {
		const members = notes.filter((n) => n.kind === kind).sort(byTitle);
		if (members.length === 0) continue;
		const group = view.el.createDiv({ cls: "mnb-view-group" });
		group.createDiv({ cls: "mnb-view-group-heading", text: `${label} (${members.length})` });
		cappedList(view.scope, group, members, (li, n) => noteRow(li, n, studyDetails(n)));
	}
}

/** Link targets of the host note that resolve to no file, in order, once each. */
function unresolvedLinks(view: BlockView): string[] {
	const { app } = view.deps;
	const file = app.vault.getFileByPath(view.path);
	const links = file === null ? [] : (app.metadataCache.getFileCache(file)?.links ?? []);
	const names = links.map((l) => l.link.split("#")[0] ?? "").filter((name) => name !== "");
	return [...new Set(names)].filter((name) => app.metadataCache.getFirstLinkpathDest(name, view.path) === null);
}

function render(view: BlockView): void {
	const chapter = chapterOf(view);
	if (chapter === null) {
		renderNotice(view.el, "This view works in chapter notes.");
		return;
	}
	if (view.deps.index.bookByCode(chapter.bookCode) === undefined) renderMissing(view.el, `book “${chapter.bookCode}”`);
	const notes = view.deps.index.byTag(chapter.tag).filter((n) => n.path !== chapter.note.path && GROUPS.some(([k]) => k === n.kind));
	if (notes.length === 0) {
		const add = (kind: KindId) => () => view.deps.actions.create(kind, view.path);
		const buttons = [
			{ label: "Add vocab", onClick: add("vocab") },
			{ label: "Add grammar", onClick: add("grammar") },
		];
		renderEmpty(view.scope, view.el, "No notes in this chapter yet.", buttons);
	} else renderGroups(view, notes);
	for (const name of unresolvedLinks(view)) renderMissing(view.el, `“${name}” is linked from this chapter but no longer exists.`);
}

function affects(change: IndexChange, view: BlockView): boolean {
	const host = view.host();
	const code = host?.props[PROP.chapterCode];
	const bookCode = host?.props[PROP.bookCode];
	if (typeof code !== "string") return false;
	const tag = chapterTag(view.deps.settings().tagRoot, code);
	return changedNotes(change).some(
		(n) => hasTag(n, tag) || (n.kind === "book" && typeof bookCode === "string" && sameCode(n.props[PROP.bookCode], bookCode)),
	);
}

/** Lower-case link names of the host, to spot a created, deleted or renamed target. */
function linkNames(view: BlockView): Set<string> {
	const { app } = view.deps;
	const file = app.vault.getFileByPath(view.path);
	const links = file === null ? [] : (app.metadataCache.getFileCache(file)?.links ?? []);
	return new Set(links.map((l) => (l.link.split("#")[0] ?? "").replace(/^.*\//, "").toLowerCase()));
}

function watch(view: () => BlockView, owner: Component, rerender: () => void): void {
	const { app } = view().deps;
	const onFile = (file: unknown, oldPath?: string): void => {
		if (!(file instanceof TFile)) return;
		const names = linkNames(view());
		const old = (oldPath ?? "").replace(/^.*\//, "").replace(/\.md$/i, "").toLowerCase();
		if (names.has(file.basename.toLowerCase()) || (old !== "" && names.has(old))) rerender();
	};
	owner.registerEvent(app.metadataCache.on("changed", (file) => file.path === view().path && rerender()));
	owner.registerEvent(app.vault.on("create", (file) => onFile(file)));
	owner.registerEvent(app.vault.on("delete", (file) => onFile(file)));
	owner.registerEvent(app.vault.on("rename", (file, oldPath) => onFile(file, oldPath)));
}

export const chapterNotesBlock: BlockDef = { language: "manabi-chapter-notes", render, affects, watch };

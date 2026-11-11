/**
 * `manabi-collection` (PRD AC-13.2, AC-13.5; Decisions Log: two host
 * modes). In a collection note: the notes tagged exactly
 * `R/collection/<code>`. In a book note: the collections tagged with the
 * book, each with its note count (mockups/index.html: Book note).
 */

import { PROP, bookTag, collectionTag } from "../../core/schema";
import type { IndexChange, NoteSummary } from "../../core/types";
import { changedNotes, type BlockDef, type BlockView } from "./block";
import { byTitle, cappedList, hasTag, noteRow, renderEmpty, renderNotice, requiredProp, studyDetails, textProp } from "./shared";

/** Manabi notes with the tag, except the note at `exclude`. */
function members(view: BlockView, tag: string, exclude: string): NoteSummary[] {
	return view.deps.index
		.byTag(tag)
		.filter((n) => n.kind !== null && n.path !== exclude)
		.sort(byTitle);
}

function renderCollection(view: BlockView, host: NoteSummary): void {
	const tag = collectionTag(view.deps.settings().tagRoot, requiredProp(host, PROP.collectionCode));
	const notes = members(view, tag, view.path);
	if (notes.length > 0) {
		cappedList(view.scope, view.el, notes, (li, n) => noteRow(li, n, studyDetails(n)));
		return;
	}
	const add = { label: "Add vocab", onClick: () => view.deps.actions.create("vocab", null) };
	renderEmpty(view.scope, view.el, "No notes in this collection yet.", [add], `Add the tag #${tag} to a note to list it here.`);
}

function countText(n: number): string {
	return n === 1 ? "1 note" : `${n} notes`;
}

function renderBook(view: BlockView, host: NoteSummary): void {
	const root = view.deps.settings().tagRoot;
	const collections = members(view, bookTag(root, requiredProp(host, PROP.bookCode)), view.path).filter((n) => n.kind === "collection");
	if (collections.length === 0) {
		const add = { label: "Add collection", onClick: () => view.deps.actions.create("collection", view.path) };
		renderEmpty(view.scope, view.el, "No collections yet.", [add]);
		return;
	}
	cappedList(view.scope, view.el, collections, (li, c) => {
		const code = textProp(c, PROP.collectionCode);
		const count = code === "" ? 0 : members(view, collectionTag(root, code), c.path).length;
		noteRow(li, c, countText(count));
	});
}

function render(view: BlockView): void {
	const host = view.host();
	if (host?.kind === "collection") renderCollection(view, host);
	else if (host?.kind === "book") renderBook(view, host);
	else renderNotice(view.el, "This view works in collection and book notes.");
}

function affects(change: IndexChange, view: BlockView): boolean {
	const host = view.host();
	const root = view.deps.settings().tagRoot;
	if (host?.kind === "collection") {
		const code = host.props[PROP.collectionCode];
		return typeof code === "string" && changedNotes(change).some((n) => hasTag(n, collectionTag(root, code)));
	}
	if (host?.kind !== "book") return false;
	// counts change with any collection tag
	const prefix = `${root}/collection/`.toLowerCase();
	return changedNotes(change).some((n) => n.kind === "collection" || n.tags.some((t) => t.toLowerCase().startsWith(prefix)));
}

export const collectionNotesBlock: BlockDef = { language: "manabi-collection", render, affects };

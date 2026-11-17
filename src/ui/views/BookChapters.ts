/**
 * `manabi-chapters` (mockups/index.html: Book note; PRD AC-13.2, AC-13.5):
 * the book's chapters by `chapter_no`, matched by the exact book code.
 */

import { PROP } from "../../core/schema";
import type { IndexChange } from "../../core/types";
import { changedNotes, type BlockDef, type BlockView } from "./block";
import { cappedList, noteRow, renderEmpty, renderNotice, requiredProp, sameCode, textProp } from "./shared";

function bookCode(view: BlockView): string | null {
	const host = view.host();
	return host?.kind === "book" ? requiredProp(host, PROP.bookCode) : null;
}

function render(view: BlockView): void {
	const code = bookCode(view);
	if (code === null) {
		renderNotice(view.el, "This view works in book notes.");
		return;
	}
	const chapters = view.deps.index.chaptersOf(code);
	if (chapters.length === 0) {
		const add = () => view.deps.actions.create("chapter", view.path);
		renderEmpty(view.scope, view.el, "No chapters yet.", [{ label: "Add chapter", onClick: add, cta: true }]);
		return;
	}
	cappedList(view.scope, view.el, chapters, (li, ch) => {
		const n = textProp(ch, PROP.chapterNo);
		noteRow(li, ch, n === "" ? "" : `chapter ${n}`);
	});
}

function affects(change: IndexChange, view: BlockView): boolean {
	const code = view.host()?.props[PROP.bookCode];
	if (typeof code !== "string" && typeof code !== "number") return false;
	return changedNotes(change).some((n) => n.kind === "chapter" && sameCode(n.props[PROP.bookCode], String(code)));
}

export const bookChaptersBlock: BlockDef = { language: "manabi-chapters", render, affects };

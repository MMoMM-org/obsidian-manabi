/**
 * `manabi-actions` (mockups/index.html: Chapter note, Book note; PRD
 * AC-13.6): add buttons for the note types that belong in the host book or
 * chapter, each opening the create form with the host as context.
 */

import type { KindId } from "../../core/types";
import type { BlockDef, BlockView } from "./block";
import { actionButton, renderNotice } from "./shared";

const ADD: Partial<Record<KindId, ReadonlyArray<readonly [KindId, string]>>> = {
	book: [
		["chapter", "Add chapter"],
		["collection", "Add collection"],
		["note", "Add note"],
		["vocab", "Add vocab"],
	],
	chapter: [
		["vocab", "Add vocab"],
		["grammar", "Add grammar"],
		["exercise", "Add exercise"],
		["collection", "Add collection"],
		["note", "Add note"],
	],
};

function render(view: BlockView): void {
	const kind = view.host()?.kind;
	const buttons = kind === null || kind === undefined ? undefined : ADD[kind];
	if (buttons === undefined) {
		renderNotice(view.el, "Add buttons are shown in book and chapter notes.");
		return;
	}
	const bar = view.el.createDiv({ cls: "mnb-view-actions" });
	for (const [target, label] of buttons) {
		actionButton(view.scope, bar, { label, onClick: () => view.deps.actions.create(target, view.path) });
	}
}

export const actionsBlock: BlockDef = { language: "manabi-actions", render };

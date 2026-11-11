/**
 * `manabi-forms` (mockups/index.html: Vocab note, states Normal and No
 * forms): the 6 verb or 9 adjective forms with the form labels; other vocab
 * types render nothing.
 */

import type { BlockDef, BlockView } from "./block";
import { ADJECTIVE_FORMS, VERB_FORMS } from "../../kinds/vocab";
import { kvRow, listProp, renderEmpty, renderNotice, vocabTypeOf } from "./shared";

type FormRow = readonly [property: string, english: string, japanese: string];

const EMPTY_VALUE = "—";

function formsFor(view: BlockView): readonly FormRow[] | null {
	const note = view.host();
	if (note === undefined) return null;
	const type = vocabTypeOf(note, view.deps.settings().tagRoot);
	return type === "verb" ? VERB_FORMS : type === "adjective" ? ADJECTIVE_FORMS : null;
}

function render(view: BlockView): void {
	const note = view.host();
	if (note?.kind !== "vocab") {
		renderNotice(view.el, "This view works in vocab notes.");
		return;
	}
	const forms = formsFor(view);
	if (forms === null) return;
	const values = forms.map(([prop]) => listProp(note, prop));
	if (values.every((v) => v === "")) {
		renderEmpty(view.scope, view.el, "No forms yet.", [{ label: "Add forms", onClick: () => view.deps.actions.edit(note.path) }]);
		return;
	}
	const grid = view.el.createDiv({ cls: "mnb-view-kv mnb-view-kv-wide" });
	forms.forEach(([, english, japanese], i) => {
		const value = kvRow(grid, (key) => {
			key.appendText(`${english} `);
			key.createEl("small", { cls: "mnb-view-jp", text: japanese });
		});
		value.setText(values[i] || EMPTY_VALUE);
	});
}

export const wordFormsBlock: BlockDef = { language: "manabi-forms", render };

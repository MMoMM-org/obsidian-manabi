/**
 * `manabi-verbs` (SDD code blocks table; PRD AC-13.2, AC-13.5): the verbs
 * whose `verb_class` equals the class named in the block (`godan`,
 * `ichidan` or `irregular`), in any note.
 */

import { PROP, VERB_CLASSES, vocabTag, type VerbClass } from "../../core/schema";
import { nk } from "../../core/text";
import type { IndexChange } from "../../core/types";
import { VOCAB_TYPE_FIELD } from "../../kinds/vocab";
import { changedNotes, type BlockDef, type BlockView } from "./block";
import { ViewDataError, byTitle, cappedList, hasTag, joinDetails, meaningOf, noteRow, renderEmpty, sameCode, textProp } from "./shared";

function verbClass(source: string): VerbClass {
	const wanted = nk(source);
	const cls = VERB_CLASSES.find((c) => c === wanted);
	if (cls === undefined) throw new ViewDataError(`unknown verb class “${source.trim()}”. Use godan, ichidan or irregular`);
	return cls;
}

function render(view: BlockView): void {
	const cls = verbClass(view.source);
	const tag = vocabTag(view.deps.settings().tagRoot, "verb");
	const verbs = view.deps.index
		.byTag(tag)
		.filter((n) => n.kind === "vocab" && sameCode(n.props[PROP.verbClass], cls))
		.sort(byTitle);
	if (verbs.length === 0) {
		const prefill = { [VOCAB_TYPE_FIELD]: "verb", [PROP.verbClass]: cls };
		const add = { label: "Add vocab", onClick: () => view.deps.actions.create("vocab", null, prefill) };
		renderEmpty(view.scope, view.el, `No ${cls} verbs yet.`, [add]);
		return;
	}
	cappedList(view.scope, view.el, verbs, (li, n) => noteRow(li, n, joinDetails(textProp(n, PROP.reading), meaningOf(n))));
}

function affects(change: IndexChange, view: BlockView): boolean {
	const tag = vocabTag(view.deps.settings().tagRoot, "verb");
	return changedNotes(change).some((n) => n.kind === "vocab" && hasTag(n, tag));
}

export const verbListBlock: BlockDef = { language: "manabi-verbs", render, affects };

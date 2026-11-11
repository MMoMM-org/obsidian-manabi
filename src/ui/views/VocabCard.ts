/**
 * `manabi-vocab` (mockups/index.html: Vocab note; PRD AC-7.7, AC-11.1): the
 * vocab card with reading, romaji, meanings and class, plus Edit and "Add
 * example sentence". Existing romaji is shown even while romaji is off.
 */

import { PROP } from "../../core/schema";
import type { Settings } from "../../core/settings";
import type { NoteSummary } from "../../core/types";
import { nativeLanguageName } from "../../kinds/shared";
import { TYPE_LABELS, VERB_CLASS_OPTIONS } from "../../kinds/vocab";
import type { BlockDef, BlockView } from "./block";
import { actionButton, kvRow, renderIcon, renderNotice, textProp, vocabTypeOf } from "./shared";

const VERB_CLASS_LABELS = new Map(VERB_CLASS_OPTIONS.map((o) => [o.value, o.label]));

function classText(note: NoteSummary, settings: Settings): string {
	const type = vocabTypeOf(note, settings.tagRoot);
	if (type === null) return "";
	const label = TYPE_LABELS[type];
	if (type === "verb") {
		const cls = textProp(note, PROP.verbClass);
		return cls === "" ? label : `${label} · ${VERB_CLASS_LABELS.get(cls) ?? cls}`;
	}
	if (type === "adjective") {
		const cls = textProp(note, PROP.adjectiveClass);
		return cls === "" ? label : `${label} · ${cls}-adjective`;
	}
	return label;
}

function textRow(card: HTMLElement, label: string, value: string): void {
	if (value !== "") kvRow(card, label).setText(value);
}

function meaningRow(view: BlockView, card: HTMLElement, label: string, value: string, icon: string): void {
	if (value === "") return;
	const settings = view.deps.settings();
	const cell = kvRow(card, label);
	if (settings.icons.enabled) renderIcon(view.deps.app, view.scope, cell, icon, view.path);
	cell.appendText(value);
}

function romajiRow(card: HTMLElement, value: string, enabled: boolean): void {
	if (value === "") return;
	const cell = kvRow(card, "Romaji");
	cell.appendText(value);
	if (!enabled) cell.createSpan({ cls: "mnb-view-help", text: " (romaji is off; existing value kept)" });
}

function render(view: BlockView): void {
	const note = view.host();
	if (note?.kind !== "vocab") {
		renderNotice(view.el, "This view works in vocab notes.");
		return;
	}
	const settings = view.deps.settings();
	const card = view.el.createDiv({ cls: "mnb-vocab-card" });
	const rows = card.createDiv({ cls: "mnb-view-kv" });
	textRow(rows, "Reading", textProp(note, PROP.reading));
	romajiRow(rows, textProp(note, PROP.romaji), settings.romaji.enabled);
	meaningRow(view, rows, "English", textProp(note, PROP.meaningEn), settings.icons.english);
	const native = settings.languages.native.trim();
	meaningRow(view, rows, native === "" ? "Native" : nativeLanguageName(native), textProp(note, PROP.meaningNative), settings.icons.native);
	textRow(rows, "Class", classText(note, settings));
	const bar = card.createDiv({ cls: "mnb-view-actions" });
	const { actions } = view.deps;
	actionButton(view.scope, bar, { label: "Edit", onClick: () => actions.edit(note.path) });
	actionButton(view.scope, bar, { label: "Add example sentence", onClick: () => actions.addExampleSentence(note.path) });
}

export const vocabCardBlock: BlockDef = { language: "manabi-vocab", render };

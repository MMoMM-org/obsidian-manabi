/**
 * "New Manabi note" type picker (mockups/index.html: Dialogs → Type picker;
 * PRD AC-2.10, AC-2.11, AC-22.1). Lists the registered kinds in schema order;
 * a pre-selected kind (folder context menu) comes first, so it is highlighted.
 */

import { SuggestModal, type App } from "obsidian";
import type { Settings } from "../../core/settings";
import { nfc } from "../../core/text";
import type { KindId } from "../../core/types";
import { registry } from "../../kinds/registry";

export interface TypePickerOptions {
	settings: Settings;
	preselect?: KindId;
	onChoose: (kind: KindId) => void;
}

interface KindChoice {
	id: KindId;
	label: string;
	hint: string;
}

/** Short descriptions under the kind names (mockup). */
const HINTS: Record<KindId, string> = {
	vocab: "語彙 · a word",
	kanji: "漢字 · one character",
	grammar: "文法",
	collection: "語彙集 · themed list",
	note: "personal note",
	book: "textbook",
	chapter: "of a book",
	exercise: "of a chapter",
};

const key = (text: string): string => nfc(text).toLowerCase();

export class TypePicker extends SuggestModal<KindChoice> {
	private readonly choices: KindChoice[];

	constructor(
		app: App,
		private readonly options: TypePickerOptions,
	) {
		super(app);
		this.setTitle("New note");
		this.setPlaceholder("Type to filter…");
		const all = registry.all(options.settings).map((k) => ({ id: k.id, label: k.label, hint: HINTS[k.id] }));
		const first = all.filter((c) => c.id === options.preselect);
		this.choices = [...first, ...all.filter((c) => c.id !== options.preselect)];
	}

	getSuggestions(query: string): KindChoice[] {
		const needle = key(query.trim());
		return this.choices.filter((c) => key(c.label).includes(needle) || key(c.hint).includes(needle));
	}

	renderSuggestion(choice: KindChoice, el: HTMLElement): void {
		el.addClass("mnb-picker-row");
		el.createEl("b", { cls: "mnb-picker-label", text: choice.label });
		el.createSpan({ cls: "mnb-picker-hint", text: choice.hint });
	}

	onChooseSuggestion(choice: KindChoice): void {
		this.options.onChoose(choice.id);
	}
}

/**
 * "Insert placeholder" picker (PRD AC-21.1): the placeholders valid for one
 * template, filtered by name or description; the chosen one is handed back
 * as `{{name}}`.
 */

import { SuggestModal, type App } from "obsidian";
import { nfc } from "../../core/text";
import type { PlaceholderDef } from "../../core/types";

export interface PlaceholderPickerOptions {
	placeholders: readonly PlaceholderDef[];
	onChoose: (text: string) => void;
}

const key = (text: string): string => nfc(text).toLowerCase();
const token = (p: PlaceholderDef): string => `{{${p.name}}}`;

export class PlaceholderPicker extends SuggestModal<PlaceholderDef> {
	constructor(
		app: App,
		private readonly options: PlaceholderPickerOptions,
	) {
		super(app);
		this.setPlaceholder("Type to filter placeholders…");
	}

	getSuggestions(query: string): PlaceholderDef[] {
		const needle = key(query.trim());
		return this.options.placeholders.filter((p) => key(p.name).includes(needle) || key(p.description).includes(needle));
	}

	renderSuggestion(p: PlaceholderDef, el: HTMLElement): void {
		el.addClass("mnb-picker-row");
		el.createEl("b", { cls: "mnb-placeholder-name", text: token(p) });
		el.createSpan({ cls: "mnb-picker-hint", text: `${p.description} · ${p.example}` });
	}

	onChooseSuggestion(p: PlaceholderDef): void {
		this.options.onChoose(token(p));
	}
}

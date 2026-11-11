/**
 * Folder suggester for text inputs: existing vault folders whose path contains
 * the typed text (NFC, any Latin case); a typed new path stays as typed.
 */

import { AbstractInputSuggest, TFolder, type App } from "obsidian";
import { nfc } from "../../core/text";

const MAX_SUGGESTIONS = 50;

/** Every folder except the vault root, in path order. */
export function vaultFolders(app: App): TFolder[] {
	const folders = app.vault.getAllLoadedFiles().filter((f): f is TFolder => f instanceof TFolder && !f.isRoot());
	return folders.sort((a, b) => nfc(a.path).localeCompare(nfc(b.path)));
}

function matchKey(text: string): string {
	return nfc(text).toLowerCase();
}

export class FolderSuggest extends AbstractInputSuggest<TFolder> {
	constructor(
		app: App,
		private readonly input: HTMLInputElement,
		private readonly onPick: (path: string) => void,
	) {
		super(app, input);
		this.limit = MAX_SUGGESTIONS;
	}

	getSuggestions(query: string): TFolder[] {
		const needle = matchKey(query.trim());
		return vaultFolders(this.app).filter((f) => matchKey(f.path).includes(needle));
	}

	renderSuggestion(folder: TFolder, el: HTMLElement): void {
		el.setText(nfc(folder.path));
	}

	selectSuggestion(folder: TFolder): void {
		const path = nfc(folder.path);
		this.setValue(path);
		this.input.focus();
		this.onPick(path);
		this.close();
	}
}

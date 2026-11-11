/**
 * Folder suggester for text inputs: existing vault folders whose path contains
 * the typed text (NFC, any Latin case); a typed new path stays as typed.
 * With options (setup folder names, mockups/index.html: Dialogs → Folder
 * names) it also lists the role's default first and a "New folder" row.
 */

import { AbstractInputSuggest, TFolder, type App } from "obsidian";
import { nfc, nfcEquals } from "../../core/text";

const MAX_SUGGESTIONS = 50;

export interface FolderSuggestOptions {
	/** Listed first, labelled "default", while it matches the typed text. */
	defaultPath?: string;
	/** Adds "＋ New folder “…”" for a typed path that is not an existing folder. */
	offerNew?: boolean;
}

type FolderChoice = { path: string; tag: "default" | "existing" | "new" | null };

/** Every folder except the vault root, in path order. */
export function vaultFolders(app: App): TFolder[] {
	const folders = app.vault.getAllLoadedFiles().filter((f): f is TFolder => f instanceof TFolder && !f.isRoot());
	return folders.sort((a, b) => nfc(a.path).localeCompare(nfc(b.path)));
}

function matchKey(text: string): string {
	return nfc(text).toLowerCase();
}

const TAG_TEXT: Record<"default" | "existing", string> = { default: "default", existing: "existing folder" };

export class FolderSuggest extends AbstractInputSuggest<FolderChoice> {
	constructor(
		app: App,
		private readonly input: HTMLInputElement,
		private readonly onPick: (path: string) => void,
		private readonly options: FolderSuggestOptions = {},
	) {
		super(app, input);
		this.limit = MAX_SUGGESTIONS;
	}

	getSuggestions(query: string): FolderChoice[] {
		const typed = query.trim();
		const needle = matchKey(typed);
		const { defaultPath, offerNew } = this.options;
		const labelled = defaultPath !== undefined || offerNew === true;
		const existing = vaultFolders(this.app).map((f) => nfc(f.path));
		const out: FolderChoice[] = [];
		if (defaultPath !== undefined && matchKey(defaultPath).includes(needle)) out.push({ path: nfc(defaultPath), tag: "default" });
		for (const path of existing) {
			if (!matchKey(path).includes(needle) || out.some((c) => nfcEquals(c.path, path))) continue;
			out.push({ path, tag: labelled ? "existing" : null });
		}
		const known = out.some((c) => nfcEquals(c.path, typed)) || existing.some((p) => nfcEquals(p, typed));
		if (offerNew === true && typed !== "" && !known) out.push({ path: nfc(typed), tag: "new" });
		return out;
	}

	renderSuggestion(choice: FolderChoice, el: HTMLElement): void {
		if (choice.tag === "new") {
			el.addClass("mnb-folder-new");
			el.setText(`＋ New folder “${choice.path}”`);
			return;
		}
		el.setText(choice.path);
		if (choice.tag !== null) el.createSpan({ cls: "mnb-folder-tag", text: TAG_TEXT[choice.tag] });
	}

	selectSuggestion(choice: FolderChoice): void {
		this.setValue(choice.path);
		this.input.focus();
		this.onPick(choice.path);
		this.close();
	}
}

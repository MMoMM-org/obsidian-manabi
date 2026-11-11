/** Fuzzy picker over the vault's existing folders; returns the chosen path in NFC. */

import { FuzzySuggestModal, type App, type TFolder } from "obsidian";
import { nfc } from "../../core/text";
import { vaultFolders } from "./FolderSuggest";

export class FolderPickModal extends FuzzySuggestModal<TFolder> {
	constructor(
		app: App,
		private readonly onPick: (path: string) => void,
	) {
		super(app);
		this.setPlaceholder("Choose a folder");
	}

	getItems(): TFolder[] {
		return vaultFolders(this.app);
	}

	getItemText(folder: TFolder): string {
		return nfc(folder.path);
	}

	onChooseItem(folder: TFolder): void {
		this.onPick(nfc(folder.path));
	}
}

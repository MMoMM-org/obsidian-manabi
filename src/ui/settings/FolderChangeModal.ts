/**
 * "Change folder" dialog of a folder role (mockup Settings → Folders): a path
 * field with the folder suggester, checked per segment, and the "Rename
 * existing folder too" offer while the old folder exists and the new path is
 * free (PRD AC-20.1).
 */

import { Modal, Notice, Setting, type App, type ToggleComponent } from "obsidian";
import type { FolderRole } from "../../core/settings";
import { errorText, nfcEquals } from "../../core/text";
import { validateFolderSetting, type RenameOffer } from "../../services/FolderRoles";
import { FolderSuggest } from "../suggest/FolderSuggest";

export interface FolderChangeOptions {
	role: FolderRole;
	label: string;
	current: string;
	/** The rename offer for a candidate path, or null. */
	offer: (path: string) => RenameOffer | null;
	/** Applies the change; `rename` is the accepted offer. */
	submit: (path: string, rename: RenameOffer | null) => Promise<void>;
}

export class FolderChangeModal extends Modal {
	private input!: HTMLInputElement;
	private errorEl!: HTMLElement;
	private renameSetting!: Setting;
	private renameToggle!: ToggleComponent;
	private suggest: FolderSuggest | null = null;
	private offer: RenameOffer | null = null;
	private busy = false;

	constructor(
		app: App,
		private readonly options: FolderChangeOptions,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle("Change folder");
		this.buildPathField();
		this.buildRenameOffer();
		this.buildButtons();
		this.updateOffer();
	}

	onClose(): void {
		this.suggest?.close();
		this.suggest = null;
		this.contentEl.empty();
	}

	private buildPathField(): void {
		const errorId = `mnb-folder-error-${this.options.role}`;
		new Setting(this.contentEl)
			.setName(this.options.label)
			.setDesc("Folder path inside the vault.")
			.addText((text) => {
				this.input = text.inputEl;
				text.setValue(this.options.current).onChange(() => this.updateOffer());
				text.inputEl.setAttribute("aria-describedby", errorId);
				this.suggest = new FolderSuggest(this.app, text.inputEl, () => this.updateOffer());
			});
		this.errorEl = this.contentEl.createDiv({ cls: "mnb-folder-error", attr: { id: errorId, role: "alert" } });
	}

	private buildRenameOffer(): void {
		this.renameSetting = new Setting(this.contentEl)
			.setName("Rename existing folder too")
			.addToggle((toggle) => (this.renameToggle = toggle.setValue(true)));
	}

	private buildButtons(): void {
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((b) => b.setButtonText("Save").setCta().onClick(() => void this.save()));
	}

	private updateOffer(): void {
		this.showError("");
		this.offer = this.options.offer(this.input.value);
		this.renameSetting.settingEl.hidden = this.offer === null;
		if (this.offer) this.renameSetting.setDesc(`Moves “${this.offer.from.path}” to “${this.offer.to}”; links are updated.`);
	}

	private showError(message: string): void {
		this.errorEl.setText(message);
		this.input.setAttribute("aria-invalid", String(message !== ""));
	}

	private async save(): Promise<void> {
		if (this.busy) return;
		const check = validateFolderSetting(this.options.role, this.input.value);
		if (!check.ok) return this.showError(check.error.message);
		if (nfcEquals(check.value, this.options.current)) return this.close();
		this.busy = true;
		try {
			await this.options.submit(check.value, this.renameToggle.getValue() ? this.offer : null);
		} catch (e) {
			new Notice(`The folder could not be changed: ${errorText(e)}`);
		} finally {
			this.busy = false;
			this.close();
		}
	}
}

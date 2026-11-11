/**
 * "Note not created" (mockups/index.html: Dialogs → Rollback report; SDD
 * Error Handling): after a partial rollback, every file or folder that could
 * not be removed, each with an Open link. The form stays open behind it.
 */

import { Modal, type App } from "obsidian";
import { splitPath } from "../../core/plan";
import { buttonRow, type ModalButton } from "./shared";

export interface RollbackReportOptions {
	message: string;
	leftovers: readonly string[];
	open: (path: string) => void;
}

export class RollbackReport extends Modal {
	constructor(
		app: App,
		private readonly options: RollbackReportOptions,
	) {
		super(app);
	}

	onOpen(): void {
		const { message, leftovers } = this.options;
		this.setTitle("Note not created");
		const el = this.contentEl;
		el.createEl("p", { text: `${message} These items are still in the vault:` });
		const list = el.createDiv({ cls: "mnb-init-list" });
		for (const path of leftovers) {
			const row = list.createDiv({ cls: "mnb-rollback-row" });
			row.createSpan({ cls: "mnb-init-chip mod-conflict", text: "left" });
			const link = row.createEl("a", { text: path, href: "#", cls: "mnb-modal-link" });
			link.addEventListener("click", (e) => {
				e.preventDefault();
				this.openPath(path);
			});
		}
		const buttons: ModalButton[] = [];
		const only = leftovers.length === 1 ? leftovers[0] : undefined;
		if (only !== undefined) buttons.push({ label: `Open ${splitPath(only).name}`, run: () => this.openPath(only) });
		buttons.push({ label: "Back to form", run: () => this.close(), cta: true });
		buttonRow(el, buttons);
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private openPath(path: string): void {
		this.close();
		this.options.open(path);
	}
}

/**
 * Small DOM helpers the Manabi modals share: the button row at the bottom
 * (mockups/index.html `.foot`) and its buttons. Built with `createEl` only.
 */

export interface ModalButton {
	label: string;
	run: () => void;
	cta?: boolean;
}

/** A right-aligned button row; returns the buttons in order. A disabled button (see `setBusy`) never runs its action. */
export function buttonRow(parent: HTMLElement, buttons: readonly ModalButton[]): HTMLButtonElement[] {
	const row = parent.createDiv({ cls: "modal-button-container mnb-modal-buttons" });
	return buttons.map((b) => {
		const el = row.createEl("button", { text: b.label, cls: b.cta === true ? "mod-cta" : undefined, attr: { type: "button" } });
		el.addEventListener("click", () => {
			if (!el.disabled) b.run();
		});
		return el;
	});
}

/** Disables every button below `parent` while `busy`. */
export function setBusy(parent: HTMLElement, busy: boolean): void {
	parent.querySelectorAll("button").forEach((b) => (b.disabled = busy));
}

/** Upper-case first letter of a template or kind id ("kanji" → "Kanji"). */
export function idLabel(id: string): string {
	return id.charAt(0).toUpperCase() + id.slice(1);
}

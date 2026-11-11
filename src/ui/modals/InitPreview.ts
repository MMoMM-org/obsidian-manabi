/**
 * Init preview step (mockups/index.html: Dialogs → Init preview; PRD AC-1.4,
 * AC-1.6): the `planInit` items grouped create / keep / conflict, with
 * Back / Cancel / Create. Nothing is written before Create.
 */

import type { InitItem, InitPlan } from "../../core/init";
import { buttonRow, setBusy } from "./shared";

export interface InitPreviewActions {
	back: () => void;
	cancel: () => void;
	/** Applies the plan; the buttons stay disabled until it settles. */
	create: () => Promise<void>;
}

export interface PreviewRow {
	action: InitItem["action"];
	text: string;
}

export const PREVIEW_TITLE = "Initialize vault: preview";
const ACTIONS: ReadonlyArray<InitItem["action"]> = ["create", "keep", "conflict"];

function itemText(item: InitItem): string {
	const { target } = item;
	if (item.action === "conflict") return item.reason ?? target.path;
	const base = target.type === "folder" ? `${target.path}/` : target.type === "home-note" ? `${target.path} (home)` : target.path;
	return item.action === "keep" ? `${base} (exists)` : base;
}

/** One row per item; created or kept templates collapse into one row at the first of them. */
export function previewRows(plan: InitPlan): PreviewRow[] {
	const rows: PreviewRow[] = [];
	for (const action of ACTIONS) {
		const items = plan.items.filter((i) => i.action === action);
		const templates = items.filter((i) => i.target.type === "template");
		const collapse = action !== "conflict" && templates.length > 1;
		for (const item of items) {
			if (collapse && item.target.type === "template") {
				if (item === templates[0]) rows.push({ action, text: `${itemText(item)} … ${templates.length} templates` });
				continue;
			}
			rows.push({ action, text: itemText(item) });
		}
	}
	return rows;
}

function conflictHelp(count: number): string {
	const lead = count === 1 ? "The conflicting item is skipped." : "The conflicting items are skipped.";
	return `${lead} Go back to choose another folder name, or create the rest now and fix it later.`;
}

function createLabel(plan: InitPlan): string {
	const n = plan.counts.create;
	if (plan.empty) return "Finish";
	return `Create ${n} item${n === 1 ? "" : "s"}`;
}

export function renderInitPreview(el: HTMLElement, plan: InitPlan, actions: InitPreviewActions): void {
	const list = el.createDiv({ cls: "mnb-init-list" });
	for (const row of previewRows(plan)) {
		const line = list.createDiv({ cls: `mnb-init-row mod-${row.action}` });
		line.createSpan({ cls: `mnb-init-chip mod-${row.action}`, text: row.action });
		line.createSpan({ cls: "mnb-init-text", text: row.text });
	}
	if (plan.empty) el.createEl("p", { cls: "mnb-modal-help", text: "Everything already exists. Finish completes the setup; nothing is written to the vault." });
	if (plan.counts.conflict > 0) el.createEl("p", { cls: "mnb-modal-help mnb-init-help", text: conflictHelp(plan.counts.conflict) });
	// Disabled buttons ignore clicks, so a second Create while applying does nothing.
	const create = async (): Promise<void> => {
		setBusy(el, true);
		try {
			await actions.create();
		} finally {
			setBusy(el, false);
		}
	};
	buttonRow(el, [
		{ label: "Back", run: actions.back },
		{ label: "Cancel", run: actions.cancel },
		{ label: createLabel(plan), run: () => void create(), cta: true },
	]);
}

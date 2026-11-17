/**
 * "Template updates" dialog (mockups/index.html: Dialogs → Template update ·
 * unchanged / modified; PRD Feature 16, AC-16.2 … AC-16.5): every template
 * with a pending newer default or a missing file, one selectable at a time,
 * with a scrollable line diff of the vault file against the bundled default.
 * A modified template is never overwritten. The diff is text nodes only.
 */

import { Modal, Notice, type App } from "obsidian";
import { splitPath } from "../../core/plan";
import { errorText } from "../../core/text";
import type { DiffLine, ManabiError, TemplateId, TemplateStatus, UpdateResult } from "../../core/types";
import type { TemplateStore } from "../../services/TemplateStore";
import { elementOf } from "../forms/input-guard";
import { buttonRow, idLabel, setBusy, type ModalButton } from "./shared";

export interface TemplateUpdateDeps {
	templates: Pick<TemplateStore, "status" | "diff" | "update" | "saveNewNext" | "skip" | "restore">;
}

const PREFIX: Record<DiffLine["op"], string> = { same: "  ", del: "- ", add: "+ " };
const LINE_CLASS: Record<DiffLine["op"], string> = { same: "mnb-diff-line", del: "mnb-diff-line mnb-diff-del", add: "mnb-diff-line mnb-diff-add" };
const SCROLL_HINT = "scroll to see all changes";

/** Unified diff lines, each one element holding a single text node. */
export function renderDiff(parent: HTMLElement, lines: readonly DiffLine[]): void {
	for (const line of lines) parent.createDiv({ cls: LINE_CLASS[line.op], text: `${PREFIX[line.op]}${line.text}` });
}

const isPending = (row: TemplateStatus): boolean => row.status === "missing" || row.newerAvailable;

const CHIP: Record<TemplateStatus["status"], string> = { update: "update available", modified: "modified", missing: "missing", default: "default" };
const ROW_HELP: Record<TemplateStatus["status"], string> = {
	update: "unchanged by you",
	modified: "you edited it; newer default exists",
	missing: "not in the template folder",
	default: "",
};

function diffHead(row: TemplateStatus): string {
	const name = idLabel(row.id);
	if (row.status === "modified") return `Your ${name} template → new default · ${SCROLL_HINT}`;
	if (row.status === "missing") return `${name} default template · ${SCROLL_HINT}`;
	return `${name} template → new default · ${SCROLL_HINT}`;
}

function messageOf(error: ManabiError): string {
	return error.detail ? `${error.message} ${error.detail}` : error.message;
}

function updateFailure(result: Extract<UpdateResult, { ok: false }>): string {
	if (result.error) return messageOf(result.error);
	if (result.reason === "modified") return "The template was edited meanwhile, so it was not updated.";
	if (result.reason === "missing") return "The template is missing; restore it instead.";
	return "The template changed during the update; nothing was replaced.";
}

export class TemplateUpdateModal extends Modal {
	private rows: TemplateStatus[] = [];
	private selected: TemplateId | null = null;
	private closed = false;
	/** An action runs or the list reloads after it: the buttons are disabled (`setBusy`) and the rows ignore selection. */
	private busy = false;

	constructor(
		app: App,
		private readonly deps: TemplateUpdateDeps,
	) {
		super(app);
		this.contentEl.addEventListener("click", (e) => this.onRowEvent(e));
		this.contentEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") this.onRowEvent(e);
		});
	}

	onOpen(): void {
		this.closed = false;
		this.setTitle("Template updates");
		this.contentEl.empty();
		this.contentEl.createEl("p", { cls: "mnb-modal-help", text: "Checking templates…" });
		void this.load(0);
	}

	onClose(): void {
		this.closed = true;
		this.contentEl.empty();
	}

	/** Reloads the pending rows; keeps the selection, else selects the row now at `index`. */
	private async load(index: number): Promise<void> {
		let rows: TemplateStatus[];
		try {
			rows = (await this.deps.templates.status()).filter(isPending);
		} catch (e) {
			if (this.closed) return;
			this.contentEl.empty();
			this.contentEl.createEl("p", { cls: "mnb-modal-error", text: `The templates could not be checked: ${errorText(e)}` });
			return;
		}
		if (this.closed) return;
		this.rows = rows;
		const kept = rows.find((r) => r.id === this.selected);
		this.selected = (kept ?? rows[Math.min(index, rows.length - 1)] ?? null)?.id ?? null;
		this.render();
	}

	private render(): void {
		const el = this.contentEl;
		el.empty();
		const row = this.rows.find((r) => r.id === this.selected);
		if (row === undefined) {
			el.createEl("p", { text: "All templates are up to date." });
			buttonRow(el, [{ label: "Close", run: () => this.close(), cta: true }]);
			return;
		}
		this.renderList(el);
		el.createDiv({ cls: "mnb-tpl-diff-head", text: diffHead(row) });
		const diff = el.createDiv({ cls: "mnb-diff mnb-diff-scroll", attr: { tabindex: "0" } });
		void this.loadDiff(diff, row.id);
		buttonRow(el, this.actions(row));
		if (row.status === "modified") {
			const file = splitPath(row.path).name.replace(/\.md$/, ".new.md");
			el.createEl("p", { cls: "mnb-modal-help", text: `Your edited template is never overwritten. The new default is saved as ${file} so you can copy what you need.` });
		}
	}

	private renderList(parent: HTMLElement): void {
		const list = parent.createDiv({ cls: "mnb-tpl-list", attr: { role: "radiogroup", "aria-label": "Templates with updates" } });
		for (const row of this.rows) {
			const on = row.id === this.selected;
			const el = list.createDiv({ cls: `mnb-tpl-row${on ? " is-selected" : ""}`, attr: { role: "radio", "aria-checked": String(on), tabindex: on ? "0" : "-1", "data-template": row.id } });
			el.createSpan({ cls: `mnb-tpl-radio${on ? " is-on" : ""}` });
			el.createEl("b", { cls: "mnb-tpl-name", text: idLabel(row.id) });
			el.createSpan({ cls: `mnb-tpl-chip mod-${row.status}`, text: CHIP[row.status] });
			el.createSpan({ cls: "mnb-modal-help", text: ROW_HELP[row.status] });
		}
	}

	private actions(row: TemplateStatus): ModalButton[] {
		const { templates } = this.deps;
		const { id } = row;
		if (row.status === "missing") return [{ label: "Restore template", cta: true, run: () => this.run(async () => this.writeMessage(await templates.restore(id))) }];
		const skip: ModalButton = { label: "Skip this update", run: () => this.run(async () => void (await templates.skip(id))) };
		if (row.status === "modified") return [skip, { label: "Save new default next to it", cta: true, run: () => this.run(async () => this.savedNext(await templates.saveNewNext(id))) }];
		return [skip, { label: `Update ${idLabel(id)}`, cta: true, run: () => this.run(async () => this.updateMessage(await templates.update(id))) }];
	}

	/** Confirms the saved file; the store records that version as handled, so the reload drops the row. */
	private savedNext(result: { ok: true; path: string } | { ok: false; error: ManabiError }): string | undefined {
		if (!result.ok) return messageOf(result.error);
		new Notice(`Saved ${result.path} next to your template.`);
		return undefined;
	}

	private writeMessage(result: { ok: true } | { ok: false; error: ManabiError }): string | undefined {
		return result.ok ? undefined : messageOf(result.error);
	}

	private updateMessage(result: UpdateResult): string | undefined {
		return result.ok ? undefined : updateFailure(result);
	}

	/** Runs an action, then reloads the list. The old rows stay unselectable until the reload has rendered the new ones. */
	private run(action: () => Promise<string | undefined>): void {
		this.busy = true;
		const index = Math.max(0, this.rows.findIndex((r) => r.id === this.selected));
		setBusy(this.contentEl, true);
		void (async () => {
			try {
				await this.attempt(action);
				if (!this.closed) await this.load(index);
			} finally {
				this.busy = false;
			}
		})();
	}

	/** A failure, returned or thrown, is a Notice. */
	private async attempt(action: () => Promise<string | undefined>): Promise<void> {
		try {
			const failure = await action();
			if (failure !== undefined) new Notice(failure);
		} catch (e) {
			new Notice(`The template could not be changed: ${errorText(e)}`);
		}
	}

	/** A late result after a re-render or close lands in the detached old element only. */
	private async loadDiff(el: HTMLElement, id: TemplateId): Promise<void> {
		try {
			renderDiff(el, await this.deps.templates.diff(id));
		} catch (e) {
			el.createDiv({ cls: "mnb-modal-error", text: `The differences could not be shown: ${errorText(e)}` });
		}
	}

	private onRowEvent(e: Event): void {
		const id = elementOf(e.target)?.closest<HTMLElement>("[data-template]")?.dataset.template;
		const row = this.rows.find((r) => r.id === id);
		if (row === undefined || this.busy) return;
		e.preventDefault();
		this.selected = row.id;
		this.render();
		this.contentEl.querySelector<HTMLElement>(`[data-template="${row.id}"]`)?.focus();
	}
}

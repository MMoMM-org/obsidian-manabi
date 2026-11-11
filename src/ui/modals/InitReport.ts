/**
 * Init report step (mockups/index.html: Dialogs → Init report; PRD AC-1.5,
 * AC-1.6): created / kept / conflict counts, the next step per conflict, and
 * the failures of a partial run.
 */

import type { InitPlan } from "../../core/init";
import type { InitReport } from "../../services/Initializer";
import { buttonRow } from "./shared";

export interface InitReportActions {
	/** Null when the home note was not created or kept. */
	openHome: (() => void) | null;
	createFirstVocab: () => void;
}

const AGAIN = "run “Initialize vault” again";

export function reportTitle(report: InitReport): string {
	if (report.failed.length > 0) return "Manabi is partly set up";
	return report.nothingToDo ? "Nothing to do" : "Manabi is set up";
}

/** The home note path when it exists after the run, else null. */
export function homeAfter(plan: InitPlan, report: InitReport): string | null {
	const home = plan.items.find((i) => i.target.type === "home-note");
	if (home === undefined) return null;
	const path = home.target.path;
	const missing = report.conflicts.some((c) => c.target.path === path) || report.failed.some((f) => f.item?.target.path === path);
	return missing ? null : path;
}

function stat(parent: HTMLElement, count: number, label: string): void {
	const el = parent.createDiv({ cls: "mnb-init-stat" });
	el.createEl("b", { text: String(count) });
	el.createSpan({ text: label });
}

function failureText(failure: InitReport["failed"][number]): string {
	const detail = failure.error.detail ? ` ${failure.error.detail}` : "";
	return `${failure.item?.target.path ?? "Settings"}: ${failure.error.message}${detail}`;
}

export function renderInitReport(el: HTMLElement, report: InitReport, actions: InitReportActions): void {
	const stats = el.createDiv({ cls: "mnb-init-stats" });
	stat(stats, report.created, "created");
	stat(stats, report.kept, "kept");
	stat(stats, report.conflicts.length, report.conflicts.length === 1 ? "conflict" : "conflicts");
	for (const failure of report.failed) el.createEl("p", { cls: "mnb-init-failure", text: failureText(failure) });
	if (report.failed.length > 0) el.createEl("p", { cls: "mnb-modal-help", text: "Run the initialize vault command again to finish." });
	else if (report.nothingToDo) el.createEl("p", { cls: "mnb-modal-help", text: "Nothing was created and no file was changed." });
	for (const conflict of report.conflicts) {
		el.createEl("p", { cls: "mnb-modal-help mnb-init-next", text: `Conflict: ${conflict.reason ?? conflict.target.path} Rename it and ${AGAIN}.` });
	}
	const buttons = [{ label: "Create your first vocab", run: actions.createFirstVocab, cta: true }];
	if (actions.openHome !== null) buttons.unshift({ label: "Open home", run: actions.openHome, cta: false });
	buttonRow(el, buttons);
}

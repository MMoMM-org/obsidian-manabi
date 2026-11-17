/**
 * "Set up Manabi" (mockups/index.html: Dialogs → Set up, Folder names, Init
 * preview, Init report; SDD User Interface & UX "First run"; PRD Feature 1).
 * One modal whose content moves through intro → folder names → preview →
 * report. The `initialize-vault` command opens it at the preview. Folder
 * names are saved (Initializer.saveFolderNames) before the preview is planned;
 * the vault is written only by Create.
 */

import { Modal, Notice, type App } from "obsidian";
import { DEFAULT_FOLDERS, type FolderRole } from "../../core/settings";
import { errorText } from "../../core/text";
import type { InitPlan } from "../../core/init";
import { validateFolderSetting } from "../../services/FolderRoles";
import type { FolderNamesResult, InitReport, Initializer } from "../../services/Initializer";
import { ROLE_LABELS } from "../settings/definitions/folders";
import { FolderSuggest } from "../suggest/FolderSuggest";
import { PREVIEW_TITLE, renderInitPreview } from "./InitPreview";
import { homeAfter, renderInitReport, reportTitle } from "./InitReport";
import { buttonRow, setBusy } from "./shared";

export interface SetupDeps {
	initializer: Pick<Initializer, "plan" | "apply" | "saveFolderNames">;
	/** The current `settings.folders`. */
	folders: () => Readonly<Record<FolderRole, string>>;
	/** Opens a vault file (the home note). */
	openPath: (path: string) => void;
	/** Opens the vocab form (report call to action). */
	createFirstVocab: () => void;
}

export interface SetupOptions {
	/** `preview`: the `initialize-vault` command and the first-run notice. */
	start: "intro" | "preview";
}

const INTRO_TEXT = "Manabi can create its folders, templates and a home note in this vault. You will see a preview first; nothing is written before you confirm.";
const FOLDERS_HELP = "Type to pick an existing folder, or enter a new path; missing folders are created later in the preview step.";
/** The folder-names step shows every role except the home note (mockup); home is saved unchanged. */
const FIELD_ROLES = ROLE_LABELS.filter(([role]) => role !== "home");

export class SetupModal extends Modal {
	private names: Record<FolderRole, string>;
	private errors: Partial<Record<FolderRole, string>> = {};
	private generalError = "";
	private suggests: FolderSuggest[] = [];
	private inputs = new Map<FolderRole, HTMLInputElement>();
	private closed = false;

	constructor(
		app: App,
		private readonly deps: SetupDeps,
		private readonly options: SetupOptions,
	) {
		super(app);
		this.names = { ...deps.folders() };
	}

	onOpen(): void {
		this.closed = false;
		if (this.options.start === "preview") this.showPreview();
		else this.showIntro();
	}

	onClose(): void {
		this.closed = true;
		this.closeSuggests();
		this.contentEl.empty();
	}

	// ── Steps ──────────────────────────────────────────────────────────

	private showIntro(): void {
		const el = this.step("Set up Manabi");
		el.createEl("p", { text: INTRO_TEXT });
		buttonRow(el, [
			{ label: "Not now", run: () => this.close() },
			{ label: "Choose folder names first", run: () => this.showFolders() },
			{ label: "Initialize", run: () => this.showPreview(), cta: true },
		]);
	}

	private showFolders(): void {
		const el = this.step("Folder names");
		el.createEl("p", { cls: "mnb-modal-help", text: FOLDERS_HELP });
		el.createDiv({ cls: "mnb-setup-general-error", text: this.generalError, attr: { role: "alert" } });
		for (const [role, label] of FIELD_ROLES) this.folderField(el, role, label);
		// Back always leads to the intro, also when the modal opened at the preview: it is the step before the folder names.
		buttonRow(el, [
			{ label: "Back", run: () => this.showIntro() },
			{ label: "Continue to preview", run: () => void this.continueToPreview(), cta: true },
		]);
	}

	private showPreview(): void {
		const planned = this.deps.initializer.plan();
		if (!planned.ok) {
			this.names = { ...this.deps.folders() };
			this.setError(planned.role, planned.error.message);
			return this.showFolders();
		}
		const el = this.step(PREVIEW_TITLE);
		renderInitPreview(el, planned.plan, {
			back: () => this.showFolders(),
			cancel: () => this.close(),
			create: () => this.apply(planned.plan),
		});
	}

	private showReport(plan: InitPlan, report: InitReport): void {
		const el = this.step(reportTitle(report));
		const home = homeAfter(plan, report);
		renderInitReport(el, report, {
			openHome:
				home === null
					? null
					: () => {
							this.close();
							this.deps.openPath(home);
						},
			createFirstVocab: () => {
				this.close();
				this.deps.createFirstVocab();
			},
		});
	}

	// ── Actions ────────────────────────────────────────────────────────

	private async continueToPreview(): Promise<void> {
		for (const [role, input] of this.inputs) this.names[role] = input.value;
		this.errors = {};
		this.generalError = "";
		const result = await this.saveNames();
		if (result === null || this.closed) return;
		if (!result.ok) {
			for (const [role, error] of Object.entries(result.errors) as Array<[FolderRole, { message: string }]>) this.setError(role, error.message);
			return this.showFolders();
		}
		this.showPreview();
	}

	/** Saves the names; disabled buttons ignore clicks, so one save runs at a time. Null when the save threw: a Notice says so and the step stays for a retry. */
	private async saveNames(): Promise<FolderNamesResult | null> {
		setBusy(this.contentEl, true);
		try {
			return await this.deps.initializer.saveFolderNames(this.names);
		} catch (e) {
			new Notice(`Saving the folder names failed: ${errorText(e)}`);
			return null;
		} finally {
			if (!this.closed) setBusy(this.contentEl, false);
		}
	}

	private async apply(plan: InitPlan): Promise<void> {
		try {
			const report = await this.deps.initializer.apply(plan);
			// Closed while applying: the run still completes, but there is no dialog to report into.
			if (!this.closed) this.showReport(plan, report);
		} catch (e) {
			new Notice(`Initialization failed: ${errorText(e)}`);
		}
	}

	// ── Helpers ────────────────────────────────────────────────────────

	/** Clears the content for a new step and returns it. */
	private step(title: string): HTMLElement {
		this.closeSuggests();
		this.contentEl.empty();
		this.setTitle(title);
		return this.contentEl;
	}

	private folderField(parent: HTMLElement, role: FolderRole, label: string): void {
		const id = `mnb-setup-${role}`;
		const errorId = `${id}-error`;
		const row = parent.createDiv({ cls: "mnb-setup-field" });
		row.createEl("label", { text: label, attr: { for: id } });
		const input = row.createEl("input", { type: "text", value: this.names[role], attr: { id, "data-role": role, "aria-describedby": errorId } });
		const error = row.createDiv({ cls: "mnb-modal-error", attr: { id: errorId, role: "alert" } });
		const show = (): void => {
			const message = this.errors[role] ?? "";
			error.setText(message);
			input.setAttribute("aria-invalid", String(message !== ""));
		};
		const update = (): void => {
			this.names[role] = input.value;
			const check = validateFolderSetting(role, input.value);
			if (check.ok) delete this.errors[role];
			else this.errors[role] = check.error.message;
			show();
		};
		input.addEventListener("input", update);
		this.inputs.set(role, input);
		this.suggests.push(new FolderSuggest(this.app, input, update, { defaultPath: DEFAULT_FOLDERS[role], offerNew: true }));
		show();
	}

	private setError(role: FolderRole, message: string): void {
		const field = FIELD_ROLES.find(([r]) => r === role);
		if (field === undefined) this.generalError = `${ROLE_LABELS.find(([r]) => r === role)?.[1] ?? role}: ${message}`;
		else this.errors[role] = message;
	}

	private closeSuggests(): void {
		for (const suggest of this.suggests) suggest.close();
		this.suggests = [];
		this.inputs.clear();
	}
}

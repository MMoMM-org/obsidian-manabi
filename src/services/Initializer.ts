/**
 * Initializer (PRD Feature 1, AC-1.1 … AC-1.7; SDD User Interface & UX
 * "First run"): the one-time first-run offer, the folder-names step, the
 * `planInit` preview and its apply. Nothing is written without a user action:
 * the first-run check only persists `initState`. Apply creates only missing
 * items, never overwrites, and does not roll back — a re-run completes it.
 */

import { Notice, normalizePath, TFile, TFolder, type Vault } from "obsidian";
import { planInit, type InitItem, type InitPlan, type Occupant } from "../core/init";
import { joinPath, splitPath } from "../core/plan";
import { DEFAULT_FOLDERS, type FolderRole, type ManabiData } from "../core/settings";
import { TemplateError } from "../core/template/engine";
import { errorText, nfc, nfcEquals } from "../core/text";
import type { ManabiError } from "../core/types";
import { validateFolderSetting, type FolderRoles } from "./FolderRoles";
import { TEMPLATE_IDS } from "./TemplateCatalogue";
import { TemplatePathError, type TemplateStore } from "./TemplateStore";

export type FirstRunDecision = "setup-modal" | "notice" | "none";

export type FolderNamesResult = { ok: true } | { ok: false; errors: Partial<Record<FolderRole, ManabiError>> };

export type InitPlanResult = { ok: true; plan: InitPlan } | { ok: false; role: FolderRole; error: ManabiError };

export interface InitReport {
	created: number;
	kept: number;
	conflicts: InitItem[];
	failed: Array<{ item: InitItem; error: ManabiError }>;
	/** The plan had nothing to create (AC-1.6); conflicts are still listed. */
	nothingToDo: boolean;
}

/** The slice of `App` Initializer uses. */
export interface InitializerApp {
	vault: Pick<Vault, "getMarkdownFiles" | "create">;
}

export interface InitializerDeps {
	app: InitializerApp;
	folders: Pick<FolderRoles, "folderOf" | "findEntry" | "findFolder" | "ensureFolder">;
	templates: Pick<TemplateStore, "restore" | "render">;
	/** The live `ManabiData`; mutated, then `save()` is called. */
	data: () => ManabiData;
	save: () => Promise<void>;
}

const ROLES = Object.keys(DEFAULT_FOLDERS) as readonly FolderRole[];
const NOTICE_TEXT = "Manabi can set up folders and templates in this vault. ";

export class Initializer {
	/** Opens the "Set up Manabi" modal; set by the UI layer. */
	onSetup: (() => void) | null = null;
	/** Starts initialisation (preview); set by the UI layer. */
	onInitialize: (() => void) | null = null;

	constructor(private readonly deps: InitializerDeps) {}

	/** Which first-run offer applies (AC-1.1, AC-1.2); reads only. */
	decideFirstRun(): FirstRunDecision {
		if (this.deps.data().initState !== "never") return "none";
		return this.deps.app.vault.getMarkdownFiles().length === 0 ? "setup-modal" : "notice";
	}

	/** Shows the first-run offer once; `dismissed` is saved before it shows (AC-1.3). No vault write (AC-1.7). */
	async checkFirstRun(): Promise<FirstRunDecision> {
		const decision = this.decideFirstRun();
		if (decision === "none") return decision;
		this.deps.data().initState = "dismissed";
		await this.deps.save();
		if (decision === "setup-modal") this.onSetup?.();
		else this.showNotice();
		return decision;
	}

	/** The folder-names step: every name validated, saved only when all are valid. */
	async saveFolderNames(names: Readonly<Record<FolderRole, string>>): Promise<FolderNamesResult> {
		const errors: Partial<Record<FolderRole, ManabiError>> = {};
		const valid: Partial<Record<FolderRole, string>> = {};
		for (const role of ROLES) {
			const check = validateFolderSetting(role, names[role]);
			if (check.ok) valid[role] = check.value;
			else errors[role] = check.error;
		}
		if (Object.keys(errors).length > 0) return { ok: false, errors };
		const settings = this.deps.data().settings;
		Object.assign(settings.folders, valid);
		settings.templateFolder = settings.folders.templates;
		await this.deps.save();
		return { ok: true };
	}

	/** The preview (AC-1.4); reads only. */
	plan(): InitPlanResult {
		const folders = { ...DEFAULT_FOLDERS };
		for (const role of ROLES) {
			const check = this.deps.folders.folderOf(role);
			if (!check.ok) return { ok: false, role, error: check.error };
			folders[role] = check.value;
		}
		return { ok: true, plan: planInit({ folders, templateIds: TEMPLATE_IDS, probe: this.probe }) };
	}

	/** Creates the plan's missing items, re-checked against the live vault (AC-1.5, AC-1.6). */
	async apply(plan: InitPlan): Promise<InitReport> {
		const report: InitReport = { created: 0, kept: 0, conflicts: [], failed: [], nothingToDo: plan.empty };
		for (const item of plan.items) {
			if (item.action === "keep") report.kept++;
			else if (item.action === "conflict") report.conflicts.push(item);
			else await this.createItem(item, report);
		}
		// Conflicts and a plan with nothing to create still count as set up; a failure leaves the state for a re-run.
		if (report.failed.length === 0 && this.deps.data().initState !== "done") {
			this.deps.data().initState = "done";
			await this.deps.save();
		}
		return report;
	}

	// ── Internals ──────────────────────────────────────────────────────

	private readonly probe = {
		entryAt: (path: string): Occupant => {
			const entry = this.deps.folders.findEntry(path);
			if (entry instanceof TFolder) return "folder";
			return entry instanceof TFile ? "file" : null;
		},
		caseTwin: (path: string): string | null => {
			const { folder, name } = splitPath(path);
			const key = nfc(name).toLowerCase();
			const twin = this.deps.folders.findFolder(folder)?.children.find((c) => nfc(c.name).toLowerCase() === key && !nfcEquals(c.name, name));
			return twin?.path ?? null;
		},
	};

	private async createItem(item: InitItem, report: InitReport): Promise<void> {
		const live = this.liveCheck(item);
		if (live === "keep") report.kept++;
		else if (live !== null) report.conflicts.push(live);
		else {
			const error = await this.write(item);
			if (error === null) report.created++;
			else report.failed.push({ item, error });
		}
	}

	/** The vault may have changed since the preview: never overwrite. */
	private liveCheck(item: InitItem): "keep" | InitItem | null {
		const { target } = item;
		const occupant = this.probe.entryAt(target.path);
		const wanted = target.type === "folder" ? "folder" : "file";
		if (occupant === wanted) return "keep";
		if (occupant !== null) return { target, action: "conflict", reason: `“${target.path}” is a ${occupant}, a ${wanted} is needed.` };
		const twin = wanted === "file" ? this.probe.caseTwin(target.path) : null;
		return twin === null ? null : { target, action: "conflict", reason: `“${twin}” already exists with a different case.` };
	}

	private async write(item: InitItem): Promise<ManabiError | null> {
		const { target } = item;
		try {
			if (target.type === "folder") await this.deps.folders.ensureFolder(target.path);
			else if (target.type === "template") {
				const result = await this.deps.templates.restore(target.id);
				return result.ok ? null : result.error;
			} else await this.writeHomeNote(target.path);
			return null;
		} catch (e) {
			return asManabiError(e, `Could not write ${target.path}.`);
		}
	}

	/** Rendered from the vault home template when there is one, so customisations apply. */
	private async writeHomeNote(path: string): Promise<void> {
		const settings = this.deps.data().settings;
		const template = this.deps.folders.findEntry(joinPath(settings.templateFolder, "home.md"));
		const { text } = await this.deps.templates.render("home", null, {}, settings.tagRoot, { useDefault: !(template instanceof TFile) });
		const { folder } = splitPath(path);
		if (folder !== "") await this.deps.folders.ensureFolder(folder);
		await this.deps.app.vault.create(normalizePath(path), text);
	}

	private showNotice(): void {
		const fragment = createFragment((f) => {
			f.appendText(NOTICE_TEXT);
			f.createEl("button", { text: "Initialize vault" }).addEventListener("click", () => this.onInitialize?.());
		});
		new Notice(fragment);
	}
}

function asManabiError(e: unknown, message: string): ManabiError {
	if (e instanceof TemplateError || e instanceof TemplatePathError) return { code: e.code, message: e.message, detail: e.detail };
	return { code: "write-failed", message, detail: errorText(e) };
}

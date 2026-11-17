/**
 * "Templates" page (PRD AC-15.7, mockup state templates): every template with
 * its status chip and Open / Restore, plus "Validate templates" and "Check for
 * updates". Status is read asynchronously once the tab or this page is shown
 * (render callbacks), never while the definitions are built: Obsidian builds
 * them at plugin load for search indexing, and plugin load reads no template.
 * It is cached until the tab is hidden or a template is restored, and the page
 * entry carries a warning while templates need attention.
 */

import { Notice, TFile, type Setting } from "obsidian";
import { errorText } from "../../../core/text";
import type { TemplateId, TemplateStatus, TemplateStatusKind, ValidationReport } from "../../../core/types";
import { TEMPLATE_IDS } from "../../../services/TemplateCatalogue";
import type { Item, SettingsContext } from "../context";

const LABELS: Record<TemplateId, string> = {
	vocab: "Vocab",
	kanji: "Kanji",
	grammar: "Grammar",
	collection: "Collection",
	note: "Note",
	book: "Book",
	chapter: "Chapter",
	exercise: "Exercise",
	home: "Home",
};

const STATUS_TEXT: Record<TemplateStatusKind, string> = {
	default: "default",
	modified: "modified",
	update: "update available",
	missing: "missing",
};

/** Template status rows, loaded on demand and kept until invalidated. */
export class TemplateStatusCache {
	private rows: Map<TemplateId, TemplateStatus> | null = null;
	private loading = false;
	/** Bumped by invalidate(); a load started under an older generation is dropped. */
	private generation = 0;
	error = "";

	constructor(private readonly ctx: () => SettingsContext) {}

	get(id: TemplateId): TemplateStatus | undefined {
		return this.rows?.get(id);
	}

	all(): TemplateStatus[] | null {
		return this.rows === null ? null : [...this.rows.values()];
	}

	/** Starts a load when nothing is cached; refreshes the tab when done. Call it from render callbacks only. */
	ensure(): void {
		if (this.rows !== null || this.loading) return;
		this.loading = true;
		void this.load();
	}

	invalidate(): void {
		this.generation++;
		this.rows = null;
		this.loading = false;
		this.error = "";
	}

	private async load(): Promise<void> {
		const ctx = this.ctx();
		const generation = this.generation;
		let rows: Map<TemplateId, TemplateStatus>;
		let error = "";
		try {
			rows = new Map((await ctx.deps.templates.status()).map((r) => [r.id, r]));
		} catch (e) {
			rows = new Map();
			error = errorText(e);
		}
		if (generation !== this.generation) return;
		this.rows = rows;
		this.error = error;
		this.loading = false;
		ctx.refresh();
	}
}

function summary(rows: TemplateStatus[] | null): string {
	if (rows === null) return "Checking…";
	const counts = new Map<TemplateStatusKind, number>();
	for (const row of rows) counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
	const parts = (["update", "missing", "modified"] as const).flatMap((k) => (counts.get(k) ? [`${counts.get(k)} ${STATUS_TEXT[k]}`] : []));
	return parts.length === 0 ? "All default" : parts.join(", ");
}

function needsAttention(rows: TemplateStatus[] | null): "warning" | null {
	return rows?.some((r) => r.status === "update" || r.status === "missing") ? "warning" : null;
}

async function openTemplate(ctx: SettingsContext, path: string): Promise<void> {
	const file = ctx.deps.folders.findEntry(path);
	if (file instanceof TFile) await ctx.app.workspace.getLeaf("tab").openFile(file, { active: true });
	else new Notice(`${path} was not found.`);
}

async function restoreTemplate(ctx: SettingsContext, cache: TemplateStatusCache, id: TemplateId): Promise<void> {
	const result = await ctx.deps.templates.restore(id);
	new Notice(result.ok ? `Template “${id}” restored.` : result.error.message);
	cache.invalidate();
	ctx.refresh();
}

function renderRow(ctx: SettingsContext, cache: TemplateStatusCache, id: TemplateId, setting: Setting): void {
	// A rendered row means the Templates page is shown, however it was reached.
	cache.ensure();
	const row = cache.get(id);
	if (row === undefined) {
		setting.setDesc(cache.error);
		setting.controlEl.createSpan({ cls: "mnb-template-status", text: cache.error === "" ? "…" : "unavailable" });
		return;
	}
	setting.setDesc(row.path);
	setting.controlEl.createSpan({ cls: `mnb-template-status mnb-template-status-${row.status}`, text: STATUS_TEXT[row.status] });
	const missing = row.status === "missing";
	setting.addButton((b) =>
		b
			.setButtonText(missing ? "Restore" : "Open")
			.setDisabled(missing && ctx.deps.readOnly())
			.onClick(() => void (missing ? restoreTemplate(ctx, cache, id) : openTemplate(ctx, row.path))),
	);
}

/** One-line summary of a template validation run (settings button and the validate-templates command). */
export function validationText(report: ValidationReport): string {
	const failed = report.entries.filter((e) => !e.ok);
	if (failed.length === 0) return `All ${report.entries.length} templates are valid.`;
	const details = failed.map((e) => `${e.id}: ${e.problems.join("; ")}`).join(" · ");
	return `${failed.length} of ${report.entries.length} templates have problems. ${details}`;
}

async function validate(ctx: SettingsContext): Promise<void> {
	try {
		new Notice(validationText(await ctx.deps.templates.validateAll()));
	} catch (e) {
		new Notice(`Templates could not be checked: ${errorText(e)}`);
	}
}

function actionsItem(ctx: SettingsContext): Item {
	return {
		name: "Template actions",
		searchable: false,
		render: (setting) => {
			setting.addButton((b) => b.setButtonText("Validate templates").onClick(() => void validate(ctx)));
			const check = ctx.deps.onCheckUpdates;
			if (check) setting.addButton((b) => b.setButtonText("Check for updates").onClick(() => check()));
		},
	};
}

export function templateItems(ctx: SettingsContext, cache: TemplateStatusCache): Item[] {
	return [
		{
			type: "page",
			name: "Templates",
			desc: "The note templates Manabi creates notes from: status, open and restore.",
			displayValue: () => summary(cache.all()),
			status: () => needsAttention(cache.all()),
			items: [
				...TEMPLATE_IDS.map((id): Item => ({ name: LABELS[id], render: (setting) => renderRow(ctx, cache, id, setting) })),
				actionsItem(ctx),
			],
		},
	];
}

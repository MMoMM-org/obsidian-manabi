/**
 * The template status mix the settings:templates screenshot shows (plan
 * T7.3; mockups/index.html, settings "templates"): Vocab and Book default,
 * Kanji with an update, Grammar modified, Chapter missing; the other
 * templates default. Statuses are the TemplateStatusKind values the
 * settings rows carry as `mnb-template-status-<status>`.
 */

import type { TemplateId, TemplateStatusKind } from "../../src/core/types";

export const TEMPLATE_MIX: Partial<Record<TemplateId, TemplateStatusKind>> = {
	vocab: "default",
	kanji: "update",
	grammar: "modified",
	book: "default",
	chapter: "missing",
};

/** The settings row label of each template (src/ui/settings/definitions/templates.ts). */
export const ROW_NAMES: Record<TemplateId, string> = {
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

/** How the scenario prepares a template's file for its status. */
export type TemplateSetup = "bundled" | "older" | "edited" | "absent";

const SETUP: Record<TemplateStatusKind, TemplateSetup> = { default: "bundled", update: "older", modified: "edited", missing: "absent" };

export function templateSetup(id: TemplateId): TemplateSetup {
	return SETUP[TEMPLATE_MIX[id] ?? "default"];
}

/** One template row as the settings page shows it (templateRowsSnippet in page.ts). */
export interface TemplateRowShown {
	name: string;
	/** The `mnb-template-status-<status>` suffix; "" while loading. */
	status: string;
	/** The row's button label. */
	button: string;
}

/** What differs between the rows shown and the planned mix (every template; unplanned ones default); empty when it matches. */
export function templateMixMismatches(shown: readonly TemplateRowShown[]): string[] {
	const out: string[] = [];
	for (const [id, name] of Object.entries(ROW_NAMES) as Array<[TemplateId, string]>) {
		const want = TEMPLATE_MIX[id] ?? "default";
		const wantButton = want === "missing" ? "Restore" : "Open";
		const row = shown.find((r) => r.name === name);
		if (row === undefined) out.push(`${name}: not shown`);
		else if (row.status !== want || row.button !== wantButton) out.push(`${name}: ${row.status} / ${row.button}, want ${want} / ${wantButton}`);
	}
	return out;
}

/**
 * Help comment at the top of each template (PRD AC-15.2, SDD ADR-5): lists the
 * placeholders of the template's kind and the properties Manabi adds itself.
 * It is an HTML comment, removed before a note is created.
 */

import type { PlaceholderDef, TemplateId } from "../types";

export const HELP_MARKER = "manabi:help";

const HELP_COMMENT = /<!-- manabi:help\s[\s\S]*?-->(?:\r?\n)?/g;

/** Keeps generated text from closing the comment early. */
function safe(text: string): string {
	return text.replace(/-->/g, "-- >");
}

export function buildHelpHeader(id: TemplateId, placeholders: readonly PlaceholderDef[], autoKeys: readonly string[]): string {
	const own = placeholders.filter((p) => p.kinds.includes(id));
	const listed = own.map((p) => `  {{${p.name}}}: ${safe(p.description)} (example: ${safe(p.example)})`);
	return [
		`<!-- ${HELP_MARKER}`,
		`Manabi template: ${id}. This help is removed from created notes.`,
		"",
		"Placeholders:",
		...(listed.length > 0 ? listed : ["  none"]),
		"",
		"Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.",
		'In properties, quote a placeholder: title: "{{title}}".',
		"",
		`Added automatically: ${autoKeys.length > 0 ? autoKeys.map(safe).join(", ") : "none"}`,
		"-->",
		"",
	].join("\n");
}

/** Removes every help comment and the line break after it. */
export function stripHelpHeader(text: string): string {
	return text.replace(HELP_COMMENT, "");
}

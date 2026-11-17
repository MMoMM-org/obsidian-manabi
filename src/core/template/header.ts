/**
 * Help comment at the top of each template (PRD AC-15.2, SDD ADR-5): lists the
 * placeholders of the template's kind and the properties Manabi adds itself.
 * It is an HTML comment, removed before a note is created.
 */

import type { PlaceholderDef, TemplateId } from "../types";

export const HELP_MARKER = "manabi:help";

const HELP_START = `<!-- ${HELP_MARKER}`;
const COMMENT_END = "-->";

/** Keeps generated text from closing the comment early. */
function safe(text: string): string {
	return text.replace(/-->/g, "-- >");
}

export function buildHelpHeader(id: TemplateId, placeholders: readonly PlaceholderDef[], autoKeys: readonly string[]): string {
	const own = placeholders.filter((p) => p.kinds.includes(id));
	const listed = own.map((p) => `  {{${p.name}}}: ${safe(p.description)} (example: ${safe(p.example)})`);
	return [
		HELP_START,
		`Manabi template: ${id}. This help is removed from created notes.`,
		"",
		"Placeholders:",
		...(listed.length > 0 ? listed : ["  none"]),
		"",
		"Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.",
		'In properties, quote a placeholder: title: "{{title}}".',
		"",
		`Added automatically: ${autoKeys.length > 0 ? autoKeys.map(safe).join(", ") : "none"}`,
		COMMENT_END,
		"",
	].join("\n");
}

/** Removes every help comment and the line break after it, in one linear pass. */
export function stripHelpHeader(text: string): string {
	let out = "";
	let from = 0;
	let search = 0;
	for (;;) {
		const start = text.indexOf(HELP_START, search);
		if (start === -1) break;
		const bodyStart = start + HELP_START.length;
		// The marker must be followed by whitespace: `manabi:helpx` is another comment.
		if (!/\s/.test(text.charAt(bodyStart))) {
			search = bodyStart;
			continue;
		}
		const end = text.indexOf(COMMENT_END, bodyStart);
		// No later start can close either, so an unclosed header ends the scan.
		if (end === -1) break;
		out += text.slice(from, start);
		const lineBreak = /^\r?\n/.exec(text.slice(end + COMMENT_END.length, end + COMMENT_END.length + 2));
		from = end + COMMENT_END.length + (lineBreak?.[0].length ?? 0);
		search = from;
	}
	return out + text.slice(from);
}

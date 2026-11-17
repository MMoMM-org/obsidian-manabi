/** Template help comment (PRD AC-15.2). */

import { describe, expect, it } from "vitest";
import { HELP_MARKER, buildHelpHeader, stripHelpHeader } from "../../../src/core/template/header";
import type { PlaceholderDef } from "../../../src/core/types";

const DEFS: PlaceholderDef[] = [
	{ name: "title", description: "Note title", example: "食べる", kinds: ["vocab", "kanji"] },
	{ name: "reading", description: "Reading in kana", example: "たべる", kinds: ["vocab"] },
	{ name: "strokes", description: "Stroke count", example: "9", kinds: ["kanji"] },
	{ name: "evil", description: "ends --> early", example: "a-->b", kinds: ["vocab"] },
];

describe("buildHelpHeader (AC-15.2)", () => {
	it("generates the help comment for one kind", () => {
		expect(buildHelpHeader("vocab", DEFS, ["tags", "aliases"])).toBe(
			[
				`<!-- ${HELP_MARKER}`,
				"Manabi template: vocab. This help is removed from created notes.",
				"",
				"Placeholders:",
				"  {{title}}: Note title (example: 食べる)",
				"  {{reading}}: Reading in kana (example: たべる)",
				"  {{evil}}: ends -- > early (example: a-- >b)",
				"",
				"Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.",
				"In properties, quote a placeholder: title: \"{{title}}\".",
				"",
				"Added automatically: tags, aliases",
				"-->",
				"",
			].join("\n"),
		);
	});

	it("lists only the placeholders of the given kind", () => {
		const help = buildHelpHeader("kanji", DEFS, []);
		expect(help).toContain("{{strokes}}");
		expect(help).not.toContain("{{reading}}");
		expect(help).toContain("Added automatically: none");
	});

	it("says so when a kind has no placeholders", () => {
		expect(buildHelpHeader("home", DEFS, [])).toContain("Placeholders:\n  none\n");
	});

	it("never closes the comment early", () => {
		const help = buildHelpHeader("vocab", DEFS, ["a-->b"]);
		expect(help.indexOf("-->")).toBe(help.length - "-->\n".length);
	});
});

describe("stripHelpHeader (AC-15.2)", () => {
	it("removes a generated header so created notes never show it", () => {
		const help = buildHelpHeader("vocab", DEFS, ["tags"]);
		expect(stripHelpHeader(`${help}---\na: 1\n---\nbody`)).toBe("---\na: 1\n---\nbody");
		expect(stripHelpHeader(`---\na: 1\n---\n${help}body`)).toBe("---\na: 1\n---\nbody");
	});

	it("removes every header, with CRLF line ends too", () => {
		expect(stripHelpHeader(`<!-- ${HELP_MARKER}\r\nx\r\n-->\r\na<!-- ${HELP_MARKER} y -->b`)).toBe("ab");
	});

	it("keeps other comments and text", () => {
		const text = "<!-- note -->\n<!-- manabi:other -->\nbody -->";
		expect(stripHelpHeader(text)).toBe(text);
	});

	it("keeps an unclosed header as written", () => {
		expect(stripHelpHeader(`<!-- ${HELP_MARKER}\nno end`)).toBe(`<!-- ${HELP_MARKER}\nno end`);
	});

	it("keeps text after the last closed header when a later one is unclosed", () => {
		expect(stripHelpHeader(`a<!-- ${HELP_MARKER} x -->\nb<!-- ${HELP_MARKER} y`)).toBe(`ab<!-- ${HELP_MARKER} y`);
	});

	it("keeps a marker without whitespace after it and still strips a later header", () => {
		expect(stripHelpHeader(`<!-- ${HELP_MARKER}x -->|<!-- ${HELP_MARKER} y -->z`)).toBe(`<!-- ${HELP_MARKER}x -->|z`);
	});

	it("strips in linear time on many unclosed starts", () => {
		const text = `<!-- ${HELP_MARKER} x `.repeat(20_000);
		const started = performance.now();
		expect(stripHelpHeader(text)).toBe(text);
		expect(performance.now() - started).toBeLessThan(1000);
	});
});

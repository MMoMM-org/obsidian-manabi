/**
 * Scalar quoting guard (SDD Implementation Examples / Frontmatter generation,
 * Gotchas): strings that a YAML 1.1 reader would turn into booleans, nulls or
 * numbers are quoted after `stringify`, whatever stringifier is injected.
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { guardedYaml, quoteAmbiguousScalars, type Yaml } from "../../src/core/yaml";

const plain: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };
const guarded = guardedYaml(plain);

/** Strings that must stay strings for YAML 1.1 and 1.2 readers. */
const CORPUS = [
	"no", "No", "NO", "yes", "Yes", "y", "Y", "n", "N", "on", "On", "off", "OFF",
	"true", "False", "null", "Null", "~", "", "1e3", "2024", "12", "-3", "1.5", ".5",
	"1_000", "1:20", "190:20:30", "0b101", "0o17", "012", "0x1F", ".inf", "-.Inf", ".NaN",
	"a: b", "---", "#hash", "[x]", "食べる",
];

describe("guardedYaml", () => {
	it.each(CORPUS)("keeps the property string %j a string for YAML 1.2 and 1.1 readers", (s) => {
		const text = guarded.stringify({ title: s, aliases: [s, "x"] });
		expect(YAML.parse(text)).toEqual({ title: s, aliases: [s, "x"] });
		expect(YAML.parse(text, { version: "1.1" })).toEqual({ title: s, aliases: [s, "x"] });
	});

	it("leaves real numbers, booleans and nulls unquoted", () => {
		const text = guarded.stringify({ strokes: 12, flag: true, off: false, ratio: 1.5, empty: null });
		expect(text).toBe("strokes: 12\nflag: true\noff: false\nratio: 1.5\nempty: null\n");
	});

	it("never quotes inside a block scalar", () => {
		const value = { description: "first line\n- no\nyes\nkey: off\n" };
		const text = guarded.stringify(value);
		expect(YAML.parse(text)).toEqual(value);
		expect(text).not.toContain('"no"');
	});

	it("quotes in nested lists and maps", () => {
		const value = { outer: { inner: "no", list: ["off", 3] }, items: [{ name: "yes" }] };
		const text = guarded.stringify(value);
		expect(YAML.parse(text, { version: "1.1" })).toEqual(value);
	});

	it("leaves ISO dates plain, as Obsidian writes date properties", () => {
		expect(guarded.stringify({ created: "2024-01-01" })).toBe("created: 2024-01-01\n");
	});

	it("keeps the stringifier's text when quoting would change the parsed data", () => {
		// A folded plain scalar whose continuation line looks like a list item.
		const folding: Yaml = { ...plain, stringify: () => "a: first\n  - no\n" };
		expect(guardedYaml(folding).stringify({})).toBe("a: first\n  - no\n");
	});

	it("parses through the injected port", () => {
		expect(guarded.parse("a: 1")).toEqual({ a: 1 });
	});
});

describe("quoteAmbiguousScalars", () => {
	it("quotes plain YAML 1.1 words after keys and list dashes", () => {
		expect(quoteAmbiguousScalars("a: no\nlist:\n  - yes\n  - 1_000\n")).toBe('a: "no"\nlist:\n  - "yes"\n  - "1_000"\n');
	});

	it("leaves quoted, flow and YAML 1.2 typed scalars alone", () => {
		const text = "a: \"no\"\nb: 'off'\nc: [no]\nd: 12\ne: true\nf: null\ng: ~\nh: .inf\n";
		expect(quoteAmbiguousScalars(text)).toBe(text);
	});

	it("measures a block scalar's indent after the list dash", () => {
		expect(quoteAmbiguousScalars("- a: |\n    x\n  b: no\n")).toBe('- a: |\n    x\n  b: "no"\n');
	});

	it("still skips the block content of a list item", () => {
		expect(quoteAmbiguousScalars("- a: |\n    no\n  b: off\n")).toBe('- a: |\n    no\n  b: "off"\n');
	});

	it("skips the block content of a bare list item", () => {
		expect(quoteAmbiguousScalars("- |\n  no\n- off\n")).toBe('- |\n  no\n- "off"\n');
	});

	it("skips block scalar content until the indentation returns", () => {
		const text = "d: |-\n  no\n  - yes\ne: off\n";
		expect(quoteAmbiguousScalars(text)).toBe('d: |-\n  no\n  - yes\ne: "off"\n');
	});
});

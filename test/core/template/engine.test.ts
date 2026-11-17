/** Template engine (SDD ADR-5, Implementation Examples / Frontmatter generation). */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import {
	BASE_PROPERTY_RULES,
	TemplateError,
	renderTemplate,
	validateProperties,
	type PropertyRules,
	type RenderInput,
	type SystemKey,
} from "../../../src/core/template/engine";
import type { PlaceholderDef, Value } from "../../../src/core/types";
import type { Yaml } from "../../../src/core/yaml";

const yamlPort: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };

function def(name: string): PlaceholderDef {
	return { name, description: `The ${name}`, example: "x", kinds: ["vocab"] };
}

const DEFS = ["title", "reading", "aliases", "kanji_form", "strokes", "meaning_en", "jlpt", "note"].map(def);

function render(template: string, values: Record<string, Value> = {}, extra: Partial<RenderInput> = {}) {
	return renderTemplate({
		template,
		values,
		placeholders: DEFS,
		systemKeys: [],
		rules: {},
		yaml: yamlPort,
		...extra,
	});
}

/** Splits rendered output into its parsed frontmatter and the body (without the one blank line the engine puts after `---`). */
function parts(text: string): { fm: Record<string, unknown>; body: string } {
	const match = /^---\n((?:[^\n]*\n)*?)---\n(?:\n)?([\s\S]*)$/.exec(text);
	if (match === null) throw new Error(`no frontmatter in ${JSON.stringify(text)}`);
	return { fm: YAML.parse(match[1] ?? "") as Record<string, unknown>, body: match[2] ?? "" };
}

function thrown(fn: () => unknown): TemplateError {
	try {
		fn();
	} catch (e) {
		if (e instanceof TemplateError) return e;
		throw e;
	}
	throw new Error("expected a TemplateError");
}

describe("renderTemplate inputs", () => {
	it("takes placeholder definitions and system keys as plain parameters", () => {
		const out = render('---\ntitle: "{{title}}"\n---\n', { title: "食べる" }, {
			placeholders: [def("title")],
			systemKeys: [{ key: "tags", value: ["manabi/vocab/verb"] }],
		});
		expect(parts(out.text).fm).toEqual({ title: "食べる", tags: ["manabi/vocab/verb"] });
	});
});

describe("body layout: exactly one blank line after the frontmatter", () => {
	it.each([
		["a block right after ---", "---\ntags: []\n---\n```manabi-vocab\n```\n"],
		["one blank line already", "---\ntags: []\n---\n\n```manabi-vocab\n```\n"],
		["several blank lines", "---\ntags: []\n---\n\n \n\t\n```manabi-vocab\n```\n"],
		["CRLF blank lines", "---\ntags: []\n---\r\n\r\n```manabi-vocab\n```\n"],
	])("normalises %s to one blank line, for bundled and vault templates alike", (_label, template) => {
		expect(render(template).text).toBe("---\ntags: []\n---\n\n```manabi-vocab\n```\n");
	});

	it("counts a {{#if}} section that renders nothing: the first content after it gets the one blank line", () => {
		const out = render("---\ntags: []\n---\n{{#if note}}> [!abstract] {{note}}\n\n{{/if}}## Notes\n");
		expect(out.text).toBe("---\ntags: []\n---\n\n## Notes\n");
		expect(render("---\ntags: []\n---\n{{#if note}}> [!abstract] {{note}}\n\n{{/if}}## Notes\n", { note: "x" }).text).toBe("---\ntags: []\n---\n\n> [!abstract] x\n\n## Notes\n");
	});

	it("adds nothing after the frontmatter when the body is empty", () => {
		expect(render("---\ntags: []\n---\n").text).toBe("---\ntags: []\n---\n");
		expect(render("---\ntags: []\n---\n\n\n").text).toBe("---\ntags: []\n---\n");
	});
});

describe("placeholder substitution (AC-15.3)", () => {
	it("substitutes known placeholders in the body", () => {
		const out = render("---\n---\n# {{title}} ({{reading}})\n", { title: "食べる", reading: "たべる" });
		expect(parts(out.text).body).toBe("# 食べる (たべる)\n");
		expect(out.warnings).toEqual([]);
	});

	it("tolerates several spaces after #if", () => {
		expect(parts(render("---\n---\n{{#if  reading }}r{{/if}}", { reading: "x" }).text).body).toBe("r");
	});

	it("gives a whole leaf with inner spaces its typed value", () => {
		expect(parts(render('---\nk: "{{ kanji_form }}"\n---\n', { kanji_form: ["食"] }).text).fm).toEqual({ k: ["食"] });
	});

	it("tolerates spaces inside the braces", () => {
		expect(parts(render("---\n---\n{{ title }}", { title: "a" }).text).body).toBe("a");
	});

	it("writes a known placeholder without a value as empty text", () => {
		expect(parts(render("---\n---\n[{{reading}}]").text).body).toBe("[]");
	});

	it("joins list values and prints numbers and booleans in text", () => {
		const out = render("---\n---\n{{kanji_form}}|{{strokes}}|{{note}}", { kanji_form: ["食", "喰"], strokes: 9, note: true });
		expect(parts(out.text).body).toBe("食, 喰|9|true");
	});

	it("keeps an unknown placeholder as written and reports it once", () => {
		const out = render("---\nx: \"{{nope}}\"\n---\n{{nope}} {{ nope }} {{other}}", {});
		expect(parts(out.text)).toEqual({ fm: { x: "{{nope}}" }, body: "{{nope}} {{ nope }} {{other}}" });
		expect(out.warnings).toEqual(["nope", "other"]);
	});

	it.each(["constructor", "__proto__", "toString", "hasOwnProperty"])("treats {{%s}} as unknown", (name) => {
		const out = render(`---\n---\n{{${name}}}`, {});
		expect(parts(out.text).body).toBe(`{{${name}}}`);
		expect(out.warnings).toEqual([name]);
	});

	it("does not read a value that is only inherited", () => {
		const values = Object.create({ title: "inherited" }) as Record<string, Value>;
		expect(parts(render("---\n---\n[{{title}}]", values).text).body).toBe("[]");
	});

	it("never substitutes inside a substituted value", () => {
		const out = render("---\nt: \"{{title}}\"\n---\n{{title}}", { title: "{{reading}}", reading: "x" });
		expect(parts(out.text)).toEqual({ fm: { t: "{{reading}}" }, body: "{{reading}}" });
	});

	it("leaves malformed braces alone", () => {
		const body = "{{}} {{1a}} {x} {{a-b}} {{#if}} {{/iff}}";
		const out = render(`---\n---\n${body}`);
		expect(parts(out.text).body).toBe(body);
		expect(out.warnings).toEqual([]);
	});
});

describe("{{#if x}} sections", () => {
	it.each<[string, Value | undefined, string]>([
		["non-empty text", "たべる", "[R: たべる]"],
		["empty text", "", "[]"],
		["missing value", undefined, "[]"],
		["non-empty list", ["a"], "[R: a]"],
		["empty list", [], "[]"],
		["true", true, "[R: true]"],
		["false", false, "[]"],
		["zero", 0, "[R: 0]"],
	])("with %s", (_, value, expected) => {
		const values: Record<string, Value> = value === undefined ? {} : { reading: value };
		const out = render("---\n---\n[{{#if reading}}R: {{reading}}{{/if}}]", values);
		expect(parts(out.text).body).toBe(expected);
	});

	it("spans lines and nests", () => {
		const tpl = "---\n---\n{{#if title}}A\n{{#if reading}}B {{reading}}\n{{/if}}C\n{{/if}}end";
		expect(parts(render(tpl, { title: "t", reading: "r" }).text).body).toBe("A\nB r\nC\nend");
		expect(parts(render(tpl, { title: "t" }).text).body).toBe("A\nC\nend");
		expect(parts(render(tpl, { reading: "r" }).text).body).toBe("end");
	});

	it("keeps an unknown condition as written, renders its content and reports it", () => {
		const out = render("---\n---\n{{#if nope}}x {{title}}{{/if}}", { title: "t" });
		expect(parts(out.text).body).toBe("{{#if nope}}x t{{/if}}");
		expect(out.warnings).toEqual(["nope"]);
	});

	it("leaves unmatched section tags as written", () => {
		expect(parts(render("---\n---\na{{/if}}b", {}).text).body).toBe("a{{/if}}b");
		expect(parts(render("---\n---\n{{#if title}}a{{title}}", { title: "t" }).text).body).toBe("{{#if title}}at");
	});

	it("works inside a frontmatter string", () => {
		const out = render('---\nd: "{{title}}{{#if reading}} ({{reading}}){{/if}}"\n---\n', { title: "t", reading: "r" });
		expect(parts(out.text).fm).toEqual({ d: "t (r)" });
	});
});

describe("frontmatter leaf substitution", () => {
	it("gives a whole-leaf placeholder its typed value", () => {
		const tpl = '---\nkanji_form: "{{kanji_form}}"\nstrokes: "{{strokes}}"\nnote: "{{note}}"\n---\n';
		const out = render(tpl, { kanji_form: ["食"], strokes: 9, note: false });
		expect(parts(out.text).fm).toEqual({ kanji_form: ["食"], strokes: 9, note: false });
	});

	it("writes a whole-leaf placeholder without a value as an empty property", () => {
		expect(parts(render('---\nreading: "{{reading}}"\n---\n').text).fm).toEqual({ reading: null });
	});

	it("substitutes inside one string node", () => {
		const out = render('---\nd: "{{title}} – {{reading}}"\n---\n', { title: "a", reading: "b" });
		expect(parts(out.text).fm).toEqual({ d: "a – b" });
	});

	it("spreads list values into a list and drops missing items", () => {
		const tpl = '---\naliases:\n  - "{{reading}}"\n  - "{{kanji_form}}"\n  - "{{title}}"\n  - fixed\n---\n';
		const out = render(tpl, { reading: "たべる", kanji_form: ["食べる", "喰べる"] });
		expect(parts(out.text).fm).toEqual({ aliases: ["たべる", "食べる", "喰べる", "fixed"] });
	});

	it("keeps a scalar placeholder item in a list as one item", () => {
		expect(parts(render('---\nl:\n  - "{{strokes}}"\n---\n', { strokes: 3 }).text).fm).toEqual({ l: [3] });
	});

	it("keeps empty, nested and mixed list items as they are", () => {
		const tpl = '---\nl:\n  - null\n  - [a]\n  - "x{{kanji_form}}"\n  - "{{nope}}"\n---\n';
		expect(parts(render(tpl, { kanji_form: ["食"] }).text).fm).toEqual({ l: [null, ["a"], "x食", "{{nope}}"] });
	});

	it("spreads only a placeholder item, not a nested list that holds one", () => {
		const out = render('---\nl:\n  - ["{{kanji_form}}"]\n---\n', { kanji_form: ["食べる", "喰べる"] });
		expect(parts(out.text).fm).toEqual({ l: [["食べる", "喰べる"]] });
	});

	it("walks nested maps and leaves non-string scalars alone", () => {
		const tpl = '---\nouter:\n  inner: "{{title}}"\n  n: 2\n  b: true\n  z: null\n---\n';
		expect(parts(render(tpl, { title: "t" }).text).fm).toEqual({ outer: { inner: "t", n: 2, b: true, z: null } });
	});

	it("does not substitute keys", () => {
		expect(parts(render('---\n"{{title}}": 1\n---\n', { title: "t" }).text).fm).toEqual({ "{{title}}": 1 });
	});

	it("keeps a __proto__ key as a plain property", () => {
		const out = render('---\n__proto__: "{{title}}"\n---\n', { title: "t" });
		const fm = parts(out.text).fm;
		expect(Object.keys(fm)).toEqual(["__proto__"]);
		expect(Object.getOwnPropertyDescriptor(fm, "__proto__")?.value).toBe("t");
	});

	it("emits frontmatter for a template without one", () => {
		const out = render("# {{title}}\n", { title: "t" }, { systemKeys: [{ key: "tags", value: ["k"] }] });
		expect(out.text).toBe("---\ntags:\n  - k\n---\n\n# t\n");
	});

	it("emits frontmatter for an empty frontmatter block", () => {
		expect(render("---\n---\nbody").text).toBe("---\n{}\n---\n\nbody");
	});

	it("emits frontmatter when the port parses the block to undefined", () => {
		const port: Yaml = { parse: () => undefined, stringify: yamlPort.stringify };
		expect(render("---\n---\nbody", {}, { yaml: port }).text).toBe("---\n{}\n---\n\nbody");
	});

	it("reads CRLF templates", () => {
		const out = render('---\r\nt: "{{title}}"\r\n---\r\nb\r\n', { title: "x" });
		expect(parts(out.text)).toEqual({ fm: { t: "x" }, body: "b\r\n" });
	});

	it("strips only a line-final CR: a CR inside the first line does not open frontmatter", () => {
		expect(render("--\r-\nb").text).toBe("---\n{}\n---\n\n--\r-\nb");
	});

	it("strips only a line-final CR: a CR inside a frontmatter value is kept", () => {
		expect(parts(render('---\nt: "a\rb"\n---\n').text).fm).toEqual({ t: "a\rb" });
	});

	it("accepts a closing line with trailing spaces and a frontmatter at the end of the file", () => {
		expect(parts(render('---\nt: "{{title}}"\n---  ', { title: "x" }).text)).toEqual({ fm: { t: "x" }, body: "" });
	});

	it("adds the final newline when the port leaves it out", () => {
		const port: Yaml = { parse: yamlPort.parse, stringify: (v) => YAML.stringify(v).trimEnd() };
		expect(render("---\na: 1\n---\nb", {}, { yaml: port }).text).toBe("---\na: 1\n---\n\nb");
	});

	it("does not treat a later --- line as the start of frontmatter", () => {
		expect(parts(render("text\n---\na: 1\n---\n").text)).toEqual({ fm: {}, body: "text\n---\na: 1\n---\n" });
	});
});

describe("help header", () => {
	it("is stripped before rendering (AC-15.2)", () => {
		const tpl = '<!-- manabi:help\n{{title}} the title\n-->\n---\nt: "{{title}}"\n---\n<!-- manabi:help\nagain {{x}}\n-->\nbody';
		const out = render(tpl, { title: "x" });
		expect(out.text).toBe("---\nt: x\n---\n\nbody");
		expect(out.warnings).toEqual([]);
	});
});

describe("frontmatter errors (AC-15.4)", () => {
	it.each([
		["a YAML syntax error", "---\na: [unclosed\n---\n"],
		["duplicate keys", "---\na: 1\na: 2\n---\n"],
		["a list at the top", "---\n- a\n---\n"],
		["a scalar at the top", "---\njust text\n---\n"],
		["an unclosed block", "---\na: 1\nbody"],
	])("surfaces %s as TemplateError template-yaml", (_, tpl) => {
		const err = thrown(() => render(tpl));
		expect(err).toBeInstanceOf(Error);
		expect(err.code).toBe("template-yaml");
		expect(err.message).toBe("The template frontmatter is not valid YAML.");
		expect(err.problems).toHaveLength(1);
		expect(err.detail).toBe(err.problems[0]);
		expect(err.name).toBe("TemplateError");
	});

	it("carries the parser message as detail", () => {
		const port: Yaml = { parse: () => { throw new Error("bad thing"); }, stringify: yamlPort.stringify };
		expect(thrown(() => render("---\na: 1\n---\n", {}, { yaml: port })).problems).toEqual(["bad thing"]);
	});

	it("names a frontmatter that is not a set of properties", () => {
		expect(thrown(() => render("---\n- a\n---\n")).problems).toEqual(["The frontmatter must be a list of properties."]);
	});

	it("names an unclosed block", () => {
		expect(thrown(() => render("---\na: 1\n")).problems).toEqual(["The frontmatter has no closing --- line."]);
	});

	it("carries a non-Error throw as text", () => {
		const port: Yaml = { parse: () => { throw "boom"; }, stringify: yamlPort.stringify };
		expect(thrown(() => render("---\na: 1\n---\n", {}, { yaml: port })).problems).toEqual(["boom"]);
	});

	it("rejects property type violations as template-property", () => {
		const err = thrown(() =>
			render('---\nstrokes: "{{title}}"\njlpt: N9\n---\n', { title: "nine" }, { rules: BASE_PROPERTY_RULES }),
		);
		expect(err.code).toBe("template-property");
		expect(err.message).toBe("The template would produce invalid properties.");
		expect(err.problems).toEqual(["strokes must be a number.", "jlpt must be one of N5, N4, N3, N2, N1."]);
		expect(err.detail).toBe("strokes must be a number.\njlpt must be one of N5, N4, N3, N2, N1.");
	});

	it("validates after system keys are injected", () => {
		const out = render('---\ntags: "{{title}}"\n---\n', { title: "t" }, {
			rules: BASE_PROPERTY_RULES,
			systemKeys: [{ key: "tags", value: ["k"] }],
		});
		expect(parts(out.text).fm).toEqual({ tags: ["t", "k"] });
	});
});

describe("validateProperties (template-property rules)", () => {
	const rules: PropertyRules = {
		...BASE_PROPERTY_RULES,
		book_code: { type: "pattern", pattern: /^[A-Za-z0-9]{2,16}$/ },
	};

	it.each<[string, unknown, string]>([
		["tags", "manabi/vocab", "tags must be a list of text values."],
		["tags", ["a", 1], "tags must be a list of text values."],
		["aliases", { a: 1 }, "aliases must be a list of text values."],
		["strokes", "9", "strokes must be a number."],
		["chapter_no", Number.NaN, "chapter_no must be a number."],
		["next_chapter", Number.POSITIVE_INFINITY, "next_chapter must be a number."],
		["jlpt", "n5", "jlpt must be one of N5, N4, N3, N2, N1."],
		["jlpt", 5, "jlpt must be one of N5, N4, N3, N2, N1."],
		["verb_class", "u-verb", "verb_class must be one of godan, ichidan, irregular."],
		["adjective_class", "no", "adjective_class must be one of i, na."],
		["book_type", "novel", "book_type must be one of study, work, utility."],
		["book_code", "G", 'book_code "G" does not match its pattern.'],
		["book_code", 12, "book_code does not match its pattern."],
		["book", "Genki", "book must be a link like [[Note]]."],
		["chapter", "[[a]] [[b]]", "chapter must be a link like [[Note]]."],
		["chapter", "[[]]", "chapter must be a link like [[Note]]."],
		["book", ["[[a]]"], "book must be a link like [[Note]]."],
	])("rejects %s = %j", (key, value, problem) => {
		expect(validateProperties({ [key]: value }, rules)).toEqual([problem]);
	});

	it.each<[string, unknown]>([
		["tags", ["a", "b"]],
		["aliases", []],
		["strokes", 0],
		["chapter_no", 12.5],
		["jlpt", "N1"],
		["verb_class", "godan"],
		["adjective_class", "na"],
		["book_type", "utility"],
		["book_code", "GenSV1"],
		["book", "[[Genki 1]]"],
		["chapter", "[[Books/Genki|Genki]]"],
		["strokes", null],
		["jlpt", ""],
		["tags", null],
		["unruled", { anything: [1] }],
		["constructor", 1],
	])("accepts %s = %j", (key, value) => {
		expect(validateProperties({ [key]: value }, rules)).toEqual([]);
	});

	it("reports every violation in property order", () => {
		expect(validateProperties({ strokes: "a", tags: "b" }, rules)).toEqual([
			"strokes must be a number.",
			"tags must be a list of text values.",
		]);
	});

	it("checks a global pattern the same way every time", () => {
		const g: PropertyRules = { code: { type: "pattern", pattern: /^ab$/g } };
		expect(validateProperties({ code: "ab" }, g)).toEqual([]);
		expect(validateProperties({ code: "ab" }, g)).toEqual([]);
	});
});

describe("system keys (AC-15.5)", () => {
	const system: SystemKey[] = [
		{ key: "tags", value: ["manabi/vocab/verb", "linker-include"] },
		{ key: "book_code", value: "GenSV1" },
		{ key: "chapter", value: "[[Genki 1 C01]]" },
	];

	it("re-adds keys the template removed", () => {
		const out = render("---\nother: 1\n---\n", {}, { systemKeys: system });
		expect(parts(out.text).fm).toEqual({
			other: 1,
			tags: ["manabi/vocab/verb", "linker-include"],
			book_code: "GenSV1",
			chapter: "[[Genki 1 C01]]",
		});
	});

	it("overrides scalar keys the template changed", () => {
		const out = render('---\nbook_code: "{{title}}"\nchapter: x\n---\n', { title: "t" }, { systemKeys: system });
		expect(parts(out.text).fm).toMatchObject({ book_code: "GenSV1", chapter: "[[Genki 1 C01]]" });
	});

	it("merges list keys with the template's values and deduplicates by NFC", () => {
		const tpl = "---\ntags:\n  - own\n  - linker-include\n  - own\n  - 3\n---\n";
		const out = render(tpl, {}, { systemKeys: [...system, { key: "aliases", value: ["ぱ", "は\u309a"] }] });
		expect(parts(out.text).fm).toMatchObject({
			tags: ["own", "linker-include", 3, "manabi/vocab/verb"],
			aliases: ["ぱ"],
		});
	});

	it.each<[string, unknown, unknown[]]>([
		["a scalar", "own", ["own", "k"]],
		["an empty value", null, ["k"]],
		["empty text", "", ["k"]],
	])("turns %s into a list before merging", (_, value, expected) => {
		const out = render(`---\ntags: ${JSON.stringify(value)}\n---\n`, {}, { systemKeys: [{ key: "tags", value: ["k"] }] });
		expect(parts(out.text).fm).toEqual({ tags: expected });
	});

	it("keeps the template's property order and appends new keys", () => {
		const out = render("---\nchapter: x\nfirst: 1\n---\n", {}, { systemKeys: system });
		expect(Object.keys(parts(out.text).fm)).toEqual(["chapter", "first", "tags", "book_code"]);
	});

	it("deduplicates repeated system keys, the last value winning", () => {
		const out = render("---\n---\n", {}, {
			systemKeys: [
				{ key: "k", value: "a" },
				{ key: "k", value: "b" },
				{ key: "tags", value: ["x"] },
				{ key: "tags", value: ["x", "y"] },
			],
		});
		expect(parts(out.text).fm).toEqual({ k: "b", tags: ["x", "y"] });
	});
});

/** Values a user may type that YAML would misread if spliced as text. */
const HOSTILE = [
	"no", "yes", "No", "off", "on", "true", "false", "null", "Null", "~", "", " ",
	"1e3", "2024", "007", "0x1F", "0o17", "+1", "-1", "1_000", ".inf", "-.inf", ".nan", "1:20", "2001-12-14",
	"a: b", "key:value", ": ", "-", "- a", "---", "...", "--- x", "#", "a #b", " #c", "[a]", "{a: b}", "}{",
	"&anchor", "*alias", "!tag", "!!str x", "%YAML", "@x", "`x`", "|", ">", "? q", "<<", "=",
	'"quoted"', "'single'", "back\\slash", "\\n", "line\nbreak", "trailing\n", "\ttab", "  lead", "trail  ",
	"\r\nwin", "\u2028sep", "\u00a0nbsp", "\u200bzw", "\ufeffbom", "\u0000nul", "\u0007bell",
	"食べる：たべる", "Ｎ５", "ﾀﾍﾞﾙ", "مرحبا", "😀 emoji", "👨‍👩‍👧", "{{title}}", "{{#if x}}y{{/if}}",
	"<!-- c -->", "-->", "</script>", "[[link]]", "%", "a,b", "a, b", "*", "&", "!",
];

describe("hostile values round-trip through the frontmatter", () => {
	it("has at least 50 hostile strings", () => {
		expect(new Set(HOSTILE).size).toBeGreaterThanOrEqual(50);
	});

	it.each(HOSTILE.map((s) => [JSON.stringify(s), s]))("whole leaf %s", (_, value) => {
		const out = render('---\ntitle: "{{title}}"\n---\n', { title: value });
		expect(parts(out.text).fm.title).toBe(value);
	});

	it.each(HOSTILE.map((s) => [JSON.stringify(s), s]))("inside a string %s", (_, value) => {
		const out = render('---\nd: "<{{title}}>"\n---\n', { title: value });
		expect(parts(out.text).fm.d).toBe(`<${value}>`);
	});

	it.each(HOSTILE.map((s) => [JSON.stringify(s), s]))("in a list %s", (_, value) => {
		const out = render('---\naliases: "{{aliases}}"\n---\n', { aliases: [value, "x"] });
		expect(parts(out.text).fm.aliases).toEqual([value, "x"]);
	});

	it("round-trips arbitrary strings", () => {
		fc.assert(
			fc.property(fc.string({ unit: "binary", maxLength: 40 }), (value) => {
				const out = render('---\ntitle: "{{title}}"\n---\n', { title: value });
				return parts(out.text).fm.title === value;
			}),
			{ numRuns: 100 },
		);
	});
});

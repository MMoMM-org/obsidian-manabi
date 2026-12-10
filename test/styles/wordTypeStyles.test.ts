// @vitest-environment node
/**
 * Word type colours in styles.css (spec 006, T3.5; SDD "Example: CSS layering", ADR-3, Implementation Gotchas).
 * Computed colours need a real browser (checked live in T5.2); this suite pins the rules, their fallbacks and their order.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface Declaration {
	prop: string;
	value: string;
}

interface Rule {
	index: number;
	selectors: string[];
	declarations: Declaration[];
}

const CSS = readFileSync(path.resolve(__dirname, "../../styles.css"), "utf8");

const normalize = (text: string): string =>
	text
		.replace(/\s+/g, " ")
		.replace(/\s*([(,])\s*/g, "$1")
		.replace(/\s+\)/g, ")")
		.replace(/'/g, '"')
		.trim();

/** Innermost `selector { declarations }` blocks in source order; at-rule wrappers are skipped. */
function parseRules(css: string): Rule[] {
	const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
	const rules: Rule[] = [];
	for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		const selectors = (match[1] ?? "").split(",").map(normalize).filter(Boolean);
		const declarations = (match[2] ?? "")
			.split(";")
			.map((part) => part.trim())
			.filter(Boolean)
			.map((part) => {
				const colon = part.indexOf(":");
				return { prop: part.slice(0, colon).trim(), value: normalize(part.slice(colon + 1)) };
			});
		rules.push({ index: rules.length, selectors, declarations });
	}
	return rules;
}

const RULES = parseRules(CSS);

function ruleFor(selector: string): Rule {
	const wanted = normalize(selector);
	const rule = RULES.find((candidate) => candidate.selectors.includes(wanted));
	if (rule === undefined) throw new Error(`no rule for ${selector}`);
	return rule;
}

const values = (rule: Rule, prop: string): string[] =>
	rule.declarations.filter((declaration) => declaration.prop === prop).map((declaration) => declaration.value);

const WORD_TYPE = "a.mnb-auto-link[data-mnb-word-type]";
const LEGEND = ".mnb-word-type-legend span";
const THEME_MIX = "color-mix(in srgb,var(--mnb-word-type-theme) 50%,var(--text-normal))";

describe("styles.css word type colours", () => {
	it.each([
		["verb", "blue"],
		["noun", "orange"],
		["adjective", "purple"],
		["adverb", "cyan"],
	])("defines the %s theme variable from --color-%s with a link colour fallback", (type, colour) => {
		const rule = ruleFor(`a.mnb-auto-link[data-mnb-word-type="${type}"]`);
		expect(values(rule, "--mnb-word-type-theme")).toEqual([`var(--color-${colour},var(--link-color))`]);
	});

	it("colours word type links with a --link-color fallback line before the color-mix line", () => {
		const colours = values(ruleFor(WORD_TYPE), "color");
		expect(colours).toHaveLength(2);
		expect(colours[0]).toBe("var(--link-color)");
		expect(colours[1]).toContain(THEME_MIX);
	});

	it("uses the per-link --mnb-word-type-color before the theme default", () => {
		const colours = values(ruleFor(WORD_TYPE), "color");
		expect(colours[1]).toBe(`var(--mnb-word-type-color,${THEME_MIX})`);
	});

	it("gives word type links a hover variant mixed towards the text colour, with a fallback line", () => {
		const colours = values(ruleFor(`${WORD_TYPE}:hover`), "color");
		expect(colours).toEqual([
			"var(--link-color-hover)",
			`color-mix(in srgb,var(--mnb-word-type-color,${THEME_MIX}) 75%,var(--text-normal))`,
		]);
	});

	it("orders the rules base link, word type, hover, manabi-plain", () => {
		const order = [
			"a.internal-link.mnb-auto-link",
			"a.mnb-auto-link.mnb-ambiguous",
			'a.mnb-auto-link[data-mnb-word-type="verb"]',
			WORD_TYPE,
			`${WORD_TYPE}:hover`,
			`.manabi-plain ${WORD_TYPE}`,
			`.manabi-plain ${WORD_TYPE}:hover`,
		].map((selector) => ruleFor(selector).index);
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});

	it("resets word type links to the link colour under .manabi-plain", () => {
		expect(values(ruleFor(`.manabi-plain ${WORD_TYPE}`), "color")).toEqual(["var(--link-color)"]);
		expect(values(ruleFor(`.manabi-plain ${WORD_TYPE}:hover`), "color")).toEqual(["var(--link-color-hover)"]);
	});

	it("keeps the dotted and double underlines in currentcolor", () => {
		expect(values(ruleFor("a.internal-link.mnb-auto-link"), "border-bottom")).toEqual(["1px dotted currentcolor"]);
		expect(values(ruleFor("a.mnb-auto-link.mnb-ambiguous"), "border-bottom")).toEqual(["3px double currentcolor"]);
		const wordTypeRules = RULES.filter((rule) => rule.selectors.some((selector) => selector.includes("data-mnb-word-type")));
		for (const rule of wordTypeRules) {
			const props = rule.declarations.map((declaration) => declaration.prop);
			expect(props).not.toContain("border-bottom");
			expect(props).not.toContain("text-decoration");
		}
	});

	it("styles the settings legend spans with the same colours", () => {
		for (const type of ["verb", "noun", "adjective", "adverb"]) {
			expect(ruleFor(`${LEGEND}[data-mnb-word-type="${type}"]`)).toBe(ruleFor(`a.mnb-auto-link[data-mnb-word-type="${type}"]`));
		}
		const colours = values(ruleFor(`${LEGEND}[data-mnb-word-type]`), "color");
		expect(colours).toEqual(["var(--link-color)", `var(--mnb-word-type-color,${THEME_MIX})`]);
	});

	// Implementation Gotchas "Legend in settings": only spans inside the legend container take the colours.
	it("scopes the legend rules to the .mnb-word-type-legend container", () => {
		const spanSelectors = RULES.flatMap((rule) => rule.selectors).filter((selector) => /(^|\s)span\[data-mnb-word-type/.test(selector));
		expect(spanSelectors.length).toBeGreaterThan(0);
		for (const selector of spanSelectors) expect(selector.startsWith(`${LEGEND}[`)).toBe(true);
	});
});

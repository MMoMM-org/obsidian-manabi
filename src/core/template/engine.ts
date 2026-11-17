/**
 * Template engine (SDD ADR-5, Implementation Examples / Frontmatter
 * generation). `{{x}}` placeholders and `{{#if x}}…{{/if}}` sections, no
 * expressions. Frontmatter is parsed, substituted leaf by leaf, extended with
 * system keys and stringified again, so user text is never spliced into YAML.
 * The caller passes placeholder definitions, system keys and property rules,
 * so this module knows nothing about note kinds.
 */

import { ADJECTIVE_CLASSES, BOOK_TYPES, JLPT_LEVELS, PROP, VERB_CLASSES } from "../schema";
import { nfc } from "../text";
import type { ErrorCode, ManabiError, PlaceholderDef, RenderResult, Value } from "../types";
import type { Yaml } from "../yaml";
import { stripHelpHeader } from "./header";

/** A property Manabi always writes. A list value is merged into the template's list, a scalar replaces. */
export interface SystemKey {
	key: string;
	value: Value;
}

export type PropertyRule =
	| { type: "string-list" }
	| { type: "number" }
	| { type: "enum"; values: readonly string[] }
	| { type: "pattern"; pattern: RegExp }
	| { type: "link" };

export type PropertyRules = Readonly<Record<string, PropertyRule>>;

const LIST: PropertyRule = { type: "string-list" };
const NUMBER: PropertyRule = { type: "number" };
const LINK: PropertyRule = { type: "link" };

/** Type rules from the SDD; code patterns are added by the caller (core/codes). */
export const BASE_PROPERTY_RULES: PropertyRules = {
	[PROP.tags]: LIST,
	[PROP.aliases]: LIST,
	[PROP.strokes]: NUMBER,
	[PROP.chapterNo]: NUMBER,
	[PROP.nextChapter]: NUMBER,
	[PROP.jlpt]: { type: "enum", values: JLPT_LEVELS },
	[PROP.verbClass]: { type: "enum", values: VERB_CLASSES },
	[PROP.adjectiveClass]: { type: "enum", values: ADJECTIVE_CLASSES },
	[PROP.bookType]: { type: "enum", values: BOOK_TYPES },
	[PROP.book]: LINK,
	[PROP.chapter]: LINK,
};

export interface RenderInput {
	template: string;
	values: Readonly<Record<string, Value>>;
	placeholders: readonly PlaceholderDef[];
	systemKeys: readonly SystemKey[];
	rules: PropertyRules;
	yaml: Yaml;
}

/** Invalid frontmatter: nothing may be written (AC-15.4). */
export class TemplateError extends Error implements ManabiError {
	readonly code: Extract<ErrorCode, "template-yaml" | "template-property">;
	readonly detail: string;
	readonly problems: readonly string[];

	constructor(code: TemplateError["code"], message: string, problems: readonly string[]) {
		super(message);
		this.name = "TemplateError";
		this.code = code;
		this.problems = problems;
		this.detail = problems.join("\n");
	}
}

function hasOwn(o: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(o, key);
}

// ── Text: tokens and sections ──────────────────────────────────────────

type Node =
	| { t: "text"; raw: string }
	| { t: "var"; raw: string; name: string }
	| { t: "if"; open: string; close: string; name: string; children: Node[] };

const TOKEN = /\{\{\s*(?:#if\s+([A-Za-z_]\w*)|(\/if)|([A-Za-z_]\w*))\s*\}\}/g;
const WHOLE_VAR = /^\{\{\s*([A-Za-z_]\w*)\s*\}\}$/;

function parse(text: string): Node[] {
	const root: Node[] = [];
	const open: Array<{ node: Extract<Node, { t: "if" }>; parent: Node[] }> = [];
	let current = root;
	let last = 0;
	for (const m of text.matchAll(TOKEN)) {
		const index = m.index ?? 0;
		if (index > last) current.push({ t: "text", raw: text.slice(last, index) });
		last = index + m[0].length;
		const [raw, ifName, closeIf, varName] = m;
		if (ifName !== undefined) {
			const node: Extract<Node, { t: "if" }> = { t: "if", open: raw, close: "", name: ifName, children: [] };
			open.push({ node, parent: current });
			current.push(node);
			current = node.children;
		} else if (closeIf !== undefined) {
			const frame = open.pop();
			if (frame === undefined) {
				current.push({ t: "text", raw });
			} else {
				frame.node.close = raw;
				current = frame.parent;
			}
		} else {
			current.push({ t: "var", raw, name: varName as string });
		}
	}
	if (last < text.length) current.push({ t: "text", raw: text.slice(last) });
	return root;
}

class Renderer {
	readonly unknown: string[] = [];
	private readonly known: Set<string>;

	constructor(
		placeholders: readonly PlaceholderDef[],
		private readonly values: Readonly<Record<string, Value>>,
	) {
		this.known = new Set(placeholders.map((p) => p.name));
	}

	/** `undefined` for unknown names (reported) and for known names without a value. */
	lookup(name: string): { known: boolean; value: Value | undefined } {
		if (!this.known.has(name)) {
			if (!this.unknown.includes(name)) this.unknown.push(name);
			return { known: false, value: undefined };
		}
		return { known: true, value: hasOwn(this.values, name) ? this.values[name] : undefined };
	}

	text(text: string): string {
		return this.nodes(parse(text));
	}

	private nodes(nodes: Node[]): string {
		return nodes.map((n) => this.node(n)).join("");
	}

	private node(n: Node): string {
		if (n.t === "text") return n.raw;
		const { known, value } = this.lookup(n.name);
		if (n.t === "var") return known ? asText(value) : n.raw;
		// Unknown or unclosed (close is still "" from parse): keep the tags as written, render the content.
		if (!known || n.close === "") return n.open + this.nodes(n.children) + n.close;
		return isPresent(value) ? this.nodes(n.children) : "";
	}

	/** A string leaf that is exactly one placeholder takes its typed value; `null` when empty. */
	leaf(s: string): unknown {
		const whole = WHOLE_VAR.exec(s);
		if (whole === null) return this.text(s);
		const { known, value } = this.lookup(whole[1] as string);
		if (!known) return s;
		return value ?? null;
	}

	tree(v: unknown): unknown {
		if (typeof v === "string") return this.leaf(v);
		if (Array.isArray(v)) return v.flatMap((item: unknown) => this.listItem(item));
		if (isMap(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.tree(x)]));
		return v;
	}

	/** In a list, a list value spreads and a missing value drops the item. */
	private listItem(item: unknown): unknown[] {
		const out = this.tree(item);
		if (typeof item === "string" && WHOLE_VAR.test(item)) {
			if (out === null) return [];
			if (Array.isArray(out)) return out;
		}
		return [out];
	}
}

function isMap(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asText(v: Value | undefined): string {
	if (v === undefined) return "";
	return Array.isArray(v) ? v.join(", ") : String(v);
}

function isPresent(v: Value | undefined): boolean {
	if (v === undefined || v === false || v === "") return false;
	return !Array.isArray(v) || v.length > 0;
}

// ── Frontmatter ────────────────────────────────────────────────────────

const YAML_MESSAGE = "The template frontmatter is not valid YAML.";
const PROPERTY_MESSAGE = "The template would produce invalid properties.";

function yamlError(problem: string): TemplateError {
	return new TemplateError("template-yaml", YAML_MESSAGE, [problem]);
}

/** `---` on the first line opens frontmatter; the next `---` line closes it. */
function splitFrontmatter(text: string): { frontmatter: string | null; body: string } {
	const lines = text.split("\n");
	if (lines[0]?.replace(/\r$/, "") !== "---") return { frontmatter: null, body: text };
	const close = lines.findIndex((line, i) => i > 0 && line.trimEnd() === "---");
	if (close === -1) throw yamlError("The frontmatter has no closing --- line.");
	const frontmatter = lines.slice(1, close).map((line) => line.replace(/\r$/, ""));
	return { frontmatter: frontmatter.join("\n"), body: lines.slice(close + 1).join("\n") };
}

function parseFrontmatter(text: string | null, yaml: Yaml): Record<string, unknown> {
	if (text === null) return {};
	let parsed: unknown;
	try {
		parsed = yaml.parse(text);
	} catch (e) {
		throw yamlError(e instanceof Error ? e.message : String(e));
	}
	if (parsed === null || parsed === undefined) return {};
	if (!isMap(parsed)) throw yamlError("The frontmatter must be a list of properties.");
	return parsed;
}

function dedupe(items: readonly unknown[]): unknown[] {
	const seen = new Set<unknown>();
	return items.filter((item) => {
		const key = typeof item === "string" ? nfc(item) : item;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

function toList(v: unknown): unknown[] {
	if (Array.isArray(v)) return v;
	return v === null || v === undefined || v === "" ? [] : [v];
}

/** System keys win over the template (AC-15.5); lists are merged and deduplicated. */
function injectSystemKeys(fm: Record<string, unknown>, keys: readonly SystemKey[]): Record<string, unknown> {
	const out = new Map(Object.entries(fm));
	for (const { key, value } of keys) {
		out.set(key, Array.isArray(value) ? dedupe([...toList(out.get(key)), ...value]) : value);
	}
	return Object.fromEntries(out);
}

function violation(key: string, rule: PropertyRule, v: unknown): string | null {
	switch (rule.type) {
		case "string-list":
			return Array.isArray(v) && v.every((x) => typeof x === "string") ? null : `${key} must be a list of text values.`;
		case "number":
			return typeof v === "number" && Number.isFinite(v) ? null : `${key} must be a number.`;
		case "enum":
			return typeof v === "string" && rule.values.includes(v) ? null : `${key} must be one of ${rule.values.join(", ")}.`;
		case "pattern":
			// A caller's /g or /y pattern keeps state between test() calls; reset it.
			rule.pattern.lastIndex = 0;
			if (typeof v !== "string") return `${key} does not match its pattern.`;
			// The value is named: a code copied from another note (a chapter's code) is otherwise hard to find.
			return rule.pattern.test(v) ? null : `${key} ${JSON.stringify(v)} does not match its pattern.`;
		case "link":
			return typeof v === "string" && /^\[\[[^[\]]+\]\]$/.test(v) ? null : `${key} must be a link like [[Note]].`;
	}
}

/** Type rules for rendered properties; empty values (`null`, `""`) pass. */
export function validateProperties(fm: Readonly<Record<string, unknown>>, rules: PropertyRules): string[] {
	const problems: string[] = [];
	for (const [key, v] of Object.entries(fm)) {
		if (!hasOwn(rules, key) || v === null || v === "") continue;
		const problem = violation(key, rules[key] as PropertyRule, v);
		if (problem !== null) problems.push(problem);
	}
	return problems;
}

/** Leading blank lines (spaces, tabs, CR) of a rendered body. */
const LEADING_BLANK_LINES = /^(?:[ \t\r]*\n)+/;

/**
 * Exactly one blank line between the closing `---` and the body, whatever
 * the template has there (bundled or the user's): Obsidian can render a
 * block or heading right after `---` wrongly. An empty body stays empty.
 */
function bodyAfterFrontmatter(body: string): string {
	const content = body.replace(LEADING_BLANK_LINES, "");
	return content.trim() === "" ? "" : `\n${content}`;
}

/**
 * Renders a template. Unknown placeholders stay as written and are returned
 * as `warnings` (names, first-seen order). Throws `TemplateError` when the
 * frontmatter is invalid or would break a property rule.
 */
export function renderTemplate(input: RenderInput): RenderResult {
	const { frontmatter, body } = splitFrontmatter(stripHelpHeader(input.template));
	const fm = parseFrontmatter(frontmatter, input.yaml);
	const r = new Renderer(input.placeholders, input.values);
	const fmOut = injectSystemKeys(r.tree(fm) as Record<string, unknown>, input.systemKeys);
	const problems = validateProperties(fmOut, input.rules);
	if (problems.length > 0) throw new TemplateError("template-property", PROPERTY_MESSAGE, problems);
	const bodyOut = bodyAfterFrontmatter(r.text(body));
	const yamlText = input.yaml.stringify(fmOut);
	const fmText = yamlText.endsWith("\n") ? yamlText : `${yamlText}\n`;
	return { text: `---\n${fmText}---\n${bodyOut}`, warnings: r.unknown };
}

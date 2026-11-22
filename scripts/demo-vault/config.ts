/**
 * The demo vault's theme, CSS snippets and third-party plugins
 * (scripts/README.md, "build-demo-vault"). Only the allowlisted paths below
 * the source vault's `.obsidian/` are ever opened; the plugins folder is
 * never listed. Code, themes and snippets are copied as they are; settings
 * (`appearance.json`, each `data.json`) are adapted to the demo and scanned
 * for secrets, absolute paths and personal data. Dev-only.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_SEPARATORS } from "../../src/core/flashcard";
import { nk } from "../../src/core/text";
import { LOGO_IMAGE, LOGO_SNIPPET, NAVIGATOR_ID, logoImage, navigatorSettings } from "./navigator";
import { plainFile } from "./safefs";
import { RELEASES, type VendorPlugins } from "./vendor";

export const CONFIG_DIR = ".obsidian";
export const THEMES: readonly string[] = ["Catppuccin", "Minimal"];
const THEME_FILES = ["theme.css", "manifest.json"];
export const SNIPPETS: readonly string[] = ["Vault_Japanese_Icon", "supercharged-links-gen"];
export const PLUGINS: readonly string[] = [
	"obsidian-spaced-repetition",
	"obsidian-style-settings",
	"obsidian-minimal-settings",
	"iconic",
	"homepage",
	"supercharged-links-obsidian",
];
/** Copied as they are; `data.json` is adapted. */
const PLUGIN_CODE = ["main.js", "manifest.json", "styles.css"];
/** A plugin without these does not load; it is not shipped. */
const PLUGIN_REQUIRED = ["main.js", "manifest.json"];
/** Shipped from a pinned release (vendor.ts), not from the source vault. */
export const VENDORED_PLUGINS: readonly string[] = RELEASES.map((r) => r.id);
/** Style Settings section ids of the shipped themes; other sections are settings of themes the demo lacks. */
const THEME_SETTINGS_PREFIX: Readonly<Record<string, string>> = { Catppuccin: "catppuccin-", Minimal: "minimal-" };
/** Spaced Repetition's own default for `tagsToReview`, used without `DemoFacts.reviewTag`. */
const SR_DEFAULT_REVIEW_TAGS = ["#review"];

const SAFE_ID = /^[A-Za-z0-9_.-]+$/;
/** The plugin holding the API key; never on the allowlist. */
const FORBIDDEN_ID = "translate";

/** Throws unless every id is one plain path segment (not `.` or `..`) and not the Translate plugin. */
export function assertSafeIds(ids: readonly string[]): void {
	for (const id of ids) {
		if (!SAFE_ID.test(id) || id === "." || id === ".." || id.toLowerCase() === FORBIDDEN_ID) throw new Error(`Unsafe allowlist id “${id}”`);
	}
}

assertSafeIds([...THEMES, ...SNIPPETS, LOGO_SNIPPET, ...PLUGINS, ...VENDORED_PLUGINS]);

/** Every path below `.obsidian/` the build may open, in a fixed order. */
export function allowlistedPaths(): string[] {
	return [
		"appearance.json",
		...THEMES.flatMap((t) => THEME_FILES.map((f) => `themes/${t}/${f}`)),
		...SNIPPETS.map((s) => `snippets/${s}.css`),
		`snippets/${LOGO_SNIPPET}.css`,
		...PLUGINS.flatMap((id) => [...PLUGIN_CODE, "data.json"].map((f) => `plugins/${id}/${f}`)),
	];
}

/** Read as text (settings, manifests, the logo snippet); the rest is only checked for existence and copied. */
function isText(rel: string): boolean {
	return rel.endsWith(".json") || rel === `snippets/${LOGO_SNIPPET}.css`;
}

export interface SourceConfig {
	/** `.obsidian`-relative path → text: `appearance.json`, the manifests and each `data.json`. */
	texts: ReadonlyMap<string, string>;
	/** `.obsidian`-relative allowlisted paths that exist. */
	present: ReadonlySet<string>;
}

/** Opens exactly the allowlisted paths of the source vault's config folder; a symlink on the way throws (safefs.ts). */
export async function readSourceConfig(vault: string): Promise<SourceConfig> {
	const texts = new Map<string, string>();
	const present = new Set<string>();
	for (const rel of allowlistedPaths()) {
		const file = await plainFile(vault, `${CONFIG_DIR}/${rel}`);
		if (file === null) continue;
		present.add(rel);
		if (isText(rel)) texts.set(rel, await readFile(file, "utf8"));
	}
	return { texts, present };
}

/** What the demo vault holds, for adapting settings to it. */
export interface DemoFacts {
	/** Vault-relative paths of the notes. */
	notes: readonly string[];
	/** Tags used in the notes, without `#`. */
	tags: ReadonlySet<string>;
	/** Manabi's flashcard tag, without `#`. */
	flashcardTag: string;
	/**
	 * Manabi's review tag, without `#` (spec 002 RV-4.2): Spaced Repetition's
	 * `tagsToReview` becomes exactly this tag. The demo build always sets it;
	 * without it (the migration of the author's vault) `tagsToReview` keeps the
	 * entries a note has, else SR's default `#review`.
	 */
	reviewTag?: string;
	/** The home note's vault path without `.md`. */
	home: string;
}

export interface Component {
	kind: "theme" | "plugin";
	/** Theme name or plugin id. */
	id: string;
	/** Display name and version from its manifest. */
	name: string;
	version: string;
}

export interface ConfigOutput {
	/** Vault-relative path → text (settings, generated). */
	files: Map<string, string>;
	/** Vault-relative paths copied from the source. */
	copies: string[];
	/** Vault-relative path → bytes written as they are: vendored plugin files, the logo image. */
	assets: Map<string, Uint8Array>;
	components: Component[];
	/** Shipped CSS snippets (names). */
	snippets: string[];
	/** One line per adapted setting. */
	changes: string[];
	/** Allowlisted components left out, with the reason. */
	skipped: string[];
}

function json(value: unknown): string {
	return `${JSON.stringify(value, null, 2)}\n`;
}

function parse(rel: string, text: string): Record<string, unknown> {
	const value: unknown = JSON.parse(text);
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${CONFIG_DIR}/${rel} is not a JSON object`);
	return value as Record<string, unknown>;
}

function manifestOf(config: SourceConfig, rel: string): { name: string; version: string } {
	const m = parse(rel, config.texts.get(rel) ?? "{}");
	return { name: typeof m["name"] === "string" ? m["name"] : "", version: typeof m["version"] === "string" ? m["version"] : "" };
}

/**
 * The demo's config files: the shipped themes, snippets and plugins (from the
 * source vault and from `vendor`), their adapted settings and the plugin list.
 * With Notebook Navigator, the logo of the logo snippet becomes its banner.
 */
export function configFiles(config: SourceConfig, facts: DemoFacts, vendor: VendorPlugins = new Map()): ConfigOutput {
	const out: ConfigOutput = { files: new Map(), copies: [], assets: new Map(), components: [], snippets: [], changes: [], skipped: [] };
	const at = (rel: string): string => `${CONFIG_DIR}/${rel}`;
	const themes = THEMES.filter((t) => {
		const ok = THEME_FILES.every((f) => config.present.has(`themes/${t}/${f}`));
		if (!ok) out.skipped.push(`theme ${t}: theme.css or manifest.json missing in the source vault`);
		return ok;
	});
	for (const t of themes) {
		out.copies.push(...THEME_FILES.map((f) => at(`themes/${t}/${f}`)));
		out.components.push({ kind: "theme", id: t, ...manifestOf(config, `themes/${t}/manifest.json`) });
	}
	const snippets = SNIPPETS.filter((s) => {
		const ok = config.present.has(`snippets/${s}.css`);
		if (!ok) out.skipped.push(`snippet ${s}: missing in the source vault`);
		return ok;
	});
	out.snippets.push(...snippets);
	out.copies.push(...snippets.map((s) => at(`snippets/${s}.css`)));
	const plugins = PLUGINS.filter((id) => {
		const missing = PLUGIN_REQUIRED.filter((f) => !config.present.has(`plugins/${id}/${f}`));
		if (missing.length > 0) out.skipped.push(`plugin ${id}: ${missing.join(", ")} missing in the source vault`);
		return missing.length === 0;
	});
	for (const id of plugins) {
		out.copies.push(...PLUGIN_CODE.filter((f) => config.present.has(`plugins/${id}/${f}`)).map((f) => at(`plugins/${id}/${f}`)));
		out.components.push({ kind: "plugin", id, ...manifestOf(config, `plugins/${id}/manifest.json`) });
		const dataRel = `plugins/${id}/data.json`;
		const raw = config.texts.get(dataRel);
		if (raw === undefined) continue;
		const data = adaptPluginData(id, parse(dataRel, raw), { facts, themes, note: (c) => out.changes.push(`${id}: ${c}`) });
		out.files.set(at(dataRel), json(data));
	}
	const vendored = VENDORED_PLUGINS.filter((id) => {
		const files = vendor.get(id);
		const missing = files === undefined ? [] : PLUGIN_REQUIRED.filter((f) => !files.has(f));
		if (files === undefined) out.skipped.push(`plugin ${id}: not vendored (npm run vendor)`);
		else if (missing.length > 0) out.skipped.push(`plugin ${id}: ${missing.join(", ")} missing in the vendored release`);
		return files !== undefined && missing.length === 0;
	});
	for (const id of vendored) {
		const files = vendor.get(id) ?? new Map<string, Uint8Array>();
		for (const [name, bytes] of files) out.assets.set(at(`plugins/${id}/${name}`), bytes);
		const manifest = parse(`plugins/${id}/manifest.json`, Buffer.from(files.get("manifest.json") ?? new Uint8Array()).toString("utf8") || "{}");
		const str = (k: string): string => (typeof manifest[k] === "string" ? (manifest[k] as string) : "");
		out.components.push({ kind: "plugin", id, name: str("name"), version: str("version") });
	}
	if (vendored.includes(NAVIGATOR_ID)) {
		const css = config.texts.get(`snippets/${LOGO_SNIPPET}.css`);
		if (css === undefined) out.skipped.push(`logo banner: snippet ${LOGO_SNIPPET} missing in the source vault`);
		else out.assets.set(LOGO_IMAGE, logoImage(css));
		out.files.set(at(`plugins/${NAVIGATOR_ID}/data.json`), json(navigatorSettings(css === undefined ? null : LOGO_IMAGE)));
	}
	const appearance = adaptAppearance(parse("appearance.json", config.texts.get("appearance.json") ?? "{}"), themes, snippets, (c) =>
		out.changes.push(`appearance.json: ${c}`),
	);
	out.files.set(at("appearance.json"), json(appearance));
	out.files.set(at("community-plugins.json"), json(["manabi", ...plugins, ...vendored]));
	for (const [rel, text] of out.files) {
		if (!rel.endsWith(".json")) continue;
		const findings = settingsFindings(JSON.parse(text));
		if (findings.length > 0) throw new Error(`${rel} still holds values the demo must not ship:\n${findings.join("\n")}`);
	}
	out.copies.sort();
	return out;
}

/** The theme only when it is shipped; only the shipped snippets enabled. */
export function adaptAppearance(
	source: Record<string, unknown>,
	themes: readonly string[],
	snippets: readonly string[],
	note: (change: string) => void,
): Record<string, unknown> {
	const out = { ...source };
	if (typeof out["cssTheme"] === "string" && !themes.includes(out["cssTheme"])) {
		note(`cssTheme ${out["cssTheme"]} removed (not shipped)`);
		delete out["cssTheme"];
	}
	const enabled = Array.isArray(out["enabledCssSnippets"]) ? (out["enabledCssSnippets"] as unknown[]) : [];
	const kept = enabled.filter((s): s is string => typeof s === "string" && snippets.includes(s));
	for (const s of enabled) if (!kept.includes(s as string)) note(`snippet ${String(s)} disabled (not shipped)`);
	out["enabledCssSnippets"] = kept;
	return out;
}

/**
 * What `adaptPluginData` adapts to. The migration of the author's vault passes
 * facts about all its notes. Spaced Repetition keeps its review data in the
 * notes; the demo also resets the author's bury state (`buryDate`, `buryList`),
 * which `keepReviewState` keeps. Iconic entries for paths and tags outside the
 * facts are removed, so facts must name the converted paths.
 */
export interface AdaptContext {
	facts: DemoFacts;
	/** The shipped themes. */
	themes: readonly string[];
	note: (change: string) => void;
	/** Keep Spaced Repetition's bury state (demo: reset). */
	keepReviewState?: boolean;
}

/** A plugin's settings adapted to the demo vault; unknown plugins keep theirs. */
export function adaptPluginData(id: string, data: Record<string, unknown>, ctx: AdaptContext): Record<string, unknown> {
	switch (id) {
		case "obsidian-spaced-repetition":
			return adaptSpacedRepetition(data, ctx);
		case "homepage":
			return adaptHomepage(data, ctx);
		case "iconic":
			return adaptIconic(data, ctx);
		case "obsidian-style-settings":
			return adaptStyleSettings(data, ctx);
		default:
			return data;
	}
}

function record(v: unknown): Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function setChanged(target: Record<string, unknown>, key: string, value: unknown, note: (c: string) => void): void {
	if (JSON.stringify(target[key]) === JSON.stringify(value)) return;
	note(`${key} ${JSON.stringify(target[key])} → ${JSON.stringify(value)}`);
	target[key] = value;
}

/**
 * Manabi's flashcard tag and card separators; Manabi's review tag when the
 * facts name one, else the review tags a demo note has; no bury state of the
 * author's reviews.
 */
function adaptSpacedRepetition(data: Record<string, unknown>, ctx: AdaptContext): Record<string, unknown> {
	const out = { ...data };
	if (ctx.keepReviewState !== true) {
		if ("buryDate" in out) setChanged(out, "buryDate", "", ctx.note);
		if ("buryList" in out) setChanged(out, "buryList", [], ctx.note);
	}
	const settings = { ...record(data["settings"]) };
	setChanged(settings, "flashcardTags", [`#${ctx.facts.flashcardTag}`], ctx.note);
	setChanged(settings, "singleLineCardSeparator", DEFAULT_SEPARATORS.oneWay, ctx.note);
	setChanged(settings, "singleLineReversedCardSeparator", DEFAULT_SEPARATORS.bothWays, ctx.note);
	setChanged(settings, "tagsToReview", reviewTagsOf(settings, ctx.facts), ctx.note);
	return { ...out, settings };
}

function reviewTagsOf(settings: Record<string, unknown>, facts: DemoFacts): string[] {
	if (facts.reviewTag !== undefined) return [`#${facts.reviewTag}`];
	const review = (Array.isArray(settings["tagsToReview"]) ? (settings["tagsToReview"] as unknown[]) : []).filter(
		(t): t is string => typeof t === "string" && hasTag(facts, t.replace(/^#/, "")),
	);
	return review.length > 0 ? review : SR_DEFAULT_REVIEW_TAGS;
}

function hasTag(facts: DemoFacts, tag: string): boolean {
	return [...facts.tags].some((t) => t === tag || t.startsWith(`${tag}/`));
}

/** Every homepage opens Manabi's home note, with or without `.md` as the source writes it (Homepage 4.3+ writes it). */
function adaptHomepage(data: Record<string, unknown>, ctx: AdaptContext): Record<string, unknown> {
	const homepages: Record<string, unknown> = {};
	for (const [name, page] of Object.entries(record(data["homepages"]))) {
		const next = { ...record(page) };
		ctx.note(`homepage “${name}”:`);
		const withExtension = typeof next["value"] === "string" && next["value"].endsWith(".md");
		setChanged(next, "value", withExtension ? `${ctx.facts.home}.md` : ctx.facts.home, (c) => ctx.note(`  ${c}`));
		setChanged(next, "kind", "File", (c) => ctx.note(`  ${c}`));
		homepages[name] = next;
	}
	return { ...data, homepages };
}

interface Condition {
	source?: unknown;
	operator?: unknown;
	value?: unknown;
}

/** Folder paths of the demo notes, every level. */
function foldersOf(notes: readonly string[]): string[] {
	const out = new Set<string>();
	for (const n of notes) {
		const parts = n.split("/").slice(0, -1);
		for (let i = 1; i <= parts.length; i++) out.add(parts.slice(0, i).join("/"));
	}
	return [...out];
}

function nameOf(p: string): string {
	return path.posix.basename(p, ".md");
}

/** True when some demo item (note or folder) meets the condition; unknown conditions never match. */
function conditionMatches(c: Condition, items: readonly string[], facts: DemoFacts): boolean {
	const value = typeof c.value === "string" ? nk(c.value) : null;
	if (value === null) return false;
	if (c.source === "name" && c.operator === "contains") return items.some((p) => nk(nameOf(p)).includes(value));
	if (c.source === "name" && c.operator === "is") return items.some((p) => nk(nameOf(p)) === value);
	if (c.source === "tags" && (c.operator === "anyContain" || c.operator === "includes")) return [...facts.tags].some((t) => nk(t).includes(value));
	return false;
}

/** Rules whose every condition matches something in the demo; icons only for existing paths. */
function adaptIconic(data: Record<string, unknown>, ctx: AdaptContext): Record<string, unknown> {
	const out = { ...data };
	const folders = foldersOf(ctx.facts.notes);
	const rules = (key: string, items: readonly string[]): void => {
		const list = Array.isArray(out[key]) ? (out[key] as unknown[]) : [];
		out[key] = list.filter((rule) => {
			const r = record(rule);
			const conditions = Array.isArray(r["conditions"]) ? (r["conditions"] as Condition[]) : [];
			const keep = conditions.length > 0 && conditions.every((c) => conditionMatches(c, items, ctx.facts));
			if (!keep) ctx.note(`${key} “${String(r["name"])}” removed (${JSON.stringify(conditions)} matches nothing in the demo)`);
			return keep;
		});
	};
	rules("fileRules", ctx.facts.notes);
	rules("folderRules", folders);
	const paths = new Set([...ctx.facts.notes, ...folders]);
	for (const key of ["fileIcons", "bookmarkIcons"]) {
		const icons = record(out[key]);
		out[key] = Object.fromEntries(
			Object.entries(icons).filter(([p]) => {
				if (!paths.has(p)) ctx.note(`${key} “${p}” removed (not in the demo)`);
				return paths.has(p);
			}),
		);
	}
	const tagIcons = record(out["tagIcons"]);
	out["tagIcons"] = Object.fromEntries(
		Object.entries(tagIcons).filter(([t]) => {
			if (!hasTag(ctx.facts, t)) ctx.note(`tagIcons “${t}” removed (no demo note has it)`);
			return hasTag(ctx.facts, t);
		}),
	);
	return out;
}

/** Only the sections of shipped themes. */
function adaptStyleSettings(data: Record<string, unknown>, ctx: AdaptContext): Record<string, unknown> {
	const prefixes = ctx.themes.map((t) => THEME_SETTINGS_PREFIX[t]).filter((p): p is string => p !== undefined);
	return Object.fromEntries(
		Object.entries(data).filter(([key]) => {
			const keep = prefixes.some((p) => key.startsWith(p));
			if (!keep) ctx.note(`“${key}” removed (a section of a theme the demo does not ship)`);
			return keep;
		}),
	);
}

/** Words of a key name (camelCase, snake_case, kebab-case) that mark a secret. */
const SECRET_WORDS = new Set([
	"key",
	"apikey",
	"token",
	"secret",
	"password",
	"passwd",
	"pwd",
	"auth",
	"authorization",
	"authorisation",
	"credential",
	"credentials",
	"cookie",
	"private",
	"access",
	"pat",
	"bearer",
]);
const ABSOLUTE_PATH = /^(?:\/(?:Users|Volumes|home|private|var|tmp|mnt|opt)\/|[A-Za-z]:[\\/]|\\\\|~\/)|file:\/\//;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
/** Token shapes, under any key. */
const TOKEN_SHAPES: ReadonlyArray<[string, RegExp]> = [
	["an sk- API key", /(?:^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/],
	["a GitHub token", /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/],
	["a Slack token", /xox[bp]-[A-Za-z0-9-]{10,}/],
	["a JWT", /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/],
	["a long hex string", /[0-9a-fA-F]{32,}/],
];
/** Base64-like run; flagged only with a digit and a letter in it, so plain URL paths and words pass. */
const LONG_RUN = /[A-Za-z0-9+/=_-]{32,}/g;

/** The words of a key: `apiKey` → api, key; `private_key` → private, key; `hotkey` stays one word. */
export function keyWords(key: string): string[] {
	return key
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.split(/[^A-Za-z0-9]+/)
		.filter((w) => w !== "")
		.map((w) => w.toLowerCase());
}

function isSecretKey(key: string): boolean {
	return keyWords(key).some((w) => SECRET_WORDS.has(w));
}

function hasValue(v: unknown): boolean {
	return v !== null && v !== undefined && v !== "" && v !== false && !(Array.isArray(v) && v.length === 0);
}

/** Keys whose values are content hashes (Manabi's template hashes): hex there is expected. */
const HASH_KEY = /hash(?:es)?$/i;
const HEX_DIGEST = /^[0-9a-f]{32,128}$/;

function stringFindings(value: string, at: string, underHashKey: boolean): string[] {
	if (ABSOLUTE_PATH.test(value)) return [`${at}: absolute path ${JSON.stringify(value)}`];
	if (EMAIL.test(value)) return [`${at}: email address`];
	if (underHashKey && HEX_DIGEST.test(value)) return [];
	const shape = TOKEN_SHAPES.find(([, re]) => re.test(value));
	if (shape !== undefined) return [`${at}: looks like ${shape[0]}`];
	const run = [...value.matchAll(LONG_RUN)].some((m) => /[0-9]/.test(m[0]) && /[A-Za-z]/.test(m[0]));
	return run ? [`${at}: looks like an encoded secret (32+ characters without spaces)`] : [];
}

/**
 * Values a shipped settings file must not hold: a value under a secret-like
 * key, an absolute or `file:` path, an email address, or a string shaped like
 * a token (a lowercase hex digest under a `…Hash`/`…Hashes` key is a content
 * hash and passes). Paths in the result are JSON paths.
 */
export function settingsFindings(value: unknown, at = "$", underHashKey = false): string[] {
	if (typeof value === "string") return stringFindings(value, at, underHashKey);
	if (Array.isArray(value)) return value.flatMap((v, i) => settingsFindings(v, `${at}[${i}]`, underHashKey));
	if (typeof value !== "object" || value === null) return [];
	return Object.entries(value).flatMap(([k, v]) => {
		const here = `${at}.${k}`;
		const secret = isSecretKey(k) && hasValue(v);
		return [...(secret ? [`${here}: secret-like key with a value`] : []), ...settingsFindings(v, here, HASH_KEY.test(k))];
	});
}

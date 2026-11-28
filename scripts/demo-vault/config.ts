/**
 * The demo vault's theme, CSS snippets and third-party plugins
 * (scripts/README.md, "build-demo-vault"). Only the allowlisted paths below
 * the source vault's `.obsidian/` are ever opened; the plugins folder is
 * never listed. Code, themes and snippets are copied as they are; settings
 * (`appearance.json`, each `data.json`) are adapted to the demo and scanned
 * for secrets, absolute paths and personal data. Notebook Navigator's source
 * settings are read for the banner only (navigator.ts). Dev-only.
 */

import { readFile } from "node:fs/promises";
import { DEFAULT_SEPARATORS } from "../../src/core/flashcard";
import { NAVIGATOR_ID, navigatorSettings, sourceBanner } from "./navigator";
import { plainFile } from "./safefs";
import { textFindings } from "./scan";
import { RELEASES, type VendorPlugins } from "./vendor";

export const CONFIG_DIR = ".obsidian";
export const THEMES: readonly string[] = ["Catppuccin", "Minimal"];
const THEME_FILES = ["theme.css", "manifest.json"];
export const SNIPPETS: readonly string[] = ["Vault_Japanese_Icon", "Quick_Switcher_Prefixes"];
export const PLUGINS: readonly string[] = [
	"obsidian-spaced-repetition",
	"obsidian-style-settings",
	"obsidian-minimal-settings",
	"homepage",
	"obsidian-another-quick-switcher",
];
/** Copied as they are; `data.json` is adapted. */
const PLUGIN_CODE = ["main.js", "manifest.json", "styles.css"];
/** A plugin without these does not load; it is not shipped. */
const PLUGIN_REQUIRED = ["main.js", "manifest.json"];
/** Shipped from a pinned release (vendor.ts), not from the source vault. */
export const VENDORED_PLUGINS: readonly string[] = RELEASES.map((r) => r.id);
/** Style Settings section ids of the shipped themes; other sections are settings of themes the demo lacks. */
const THEME_SETTINGS_PREFIX: Readonly<Record<string, string>> = { Catppuccin: "catppuccin-", Minimal: "minimal-" };
/** Spaced Repetition's own default for `tagsToReview`, used when `DemoFacts.reviewTag` is null. */
const SR_DEFAULT_REVIEW_TAGS = ["#review"];

const SAFE_ID = /^[A-Za-z0-9_.-]+$/;
/**
 * Plugins never on the allowlist: Translate holds the API key; the others the
 * demo dropped (SDD ADR-6). Re-adding one needs a deliberate edit here.
 */
export const NEVER_SHIP: readonly string[] = ["translate", "iconic", "supercharged-links-obsidian", "folder-notes", "custom-sort", "virtual-linker"];

/** Throws unless every id is one plain path segment (not `.` or `..`) and not a never-ship plugin. */
export function assertSafeIds(ids: readonly string[]): void {
	for (const id of ids) {
		if (!SAFE_ID.test(id) || id === "." || id === ".." || NEVER_SHIP.includes(id.toLowerCase())) throw new Error(`Unsafe allowlist id “${id}”`);
	}
}

assertSafeIds([...THEMES, ...SNIPPETS, ...PLUGINS, ...VENDORED_PLUGINS]);

/** Notebook Navigator's settings in the source vault: read for the banner only, never shipped. */
const NAVIGATOR_SOURCE = `plugins/${NAVIGATOR_ID}/data.json`;

/** Obsidian's hotkeys; shipped without those of plugins the demo lacks (`adaptHotkeys`). */
const HOTKEYS = "hotkeys.json";
/** The source vault's enabled plugins: read to tell plugin hotkeys from core ones, never shipped (the demo writes its own). */
const SOURCE_PLUGIN_LIST = "community-plugins.json";

/** Every path below `.obsidian/` the build may open, in a fixed order. */
export function allowlistedPaths(): string[] {
	return [
		"appearance.json",
		HOTKEYS,
		SOURCE_PLUGIN_LIST,
		...THEMES.flatMap((t) => THEME_FILES.map((f) => `themes/${t}/${f}`)),
		...SNIPPETS.map((s) => `snippets/${s}.css`),
		...PLUGINS.flatMap((id) => [...PLUGIN_CODE, "data.json"].map((f) => `plugins/${id}/${f}`)),
		NAVIGATOR_SOURCE,
	];
}

/** Read as text (settings, manifests); the rest is only checked for existence and copied. */
function isText(rel: string): boolean {
	return rel.endsWith(".json");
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
	 * `tagsToReview` becomes exactly this tag. Null when Manabi has no review
	 * root; `tagsToReview` then keeps the entries a note has, else SR's default `#review`.
	 */
	reviewTag: string | null;
	/** The home note's vault path without `.md`. */
	home: string;
	/** Vault-relative paths of the source vault's image files; Notebook Navigator's banner must be one of them. */
	images: readonly string[];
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
	/** Vault-relative paths copied from the source, Notebook Navigator's banner included. */
	copies: string[];
	/** Vault-relative path → bytes written as they are: vendored plugin files. */
	assets: Map<string, Uint8Array>;
	/** Notebook Navigator's banner, the vault logo (a copied image), or null when none is shipped. */
	banner: string | null;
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
 * With Notebook Navigator, the banner its source settings name is shipped.
 */
export function configFiles(config: SourceConfig, facts: DemoFacts, vendor: VendorPlugins = new Map()): ConfigOutput {
	const out: ConfigOutput = { files: new Map(), copies: [], assets: new Map(), banner: null, components: [], snippets: [], changes: [], skipped: [] };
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
		const raw = config.texts.get(NAVIGATOR_SOURCE);
		const found = sourceBanner(raw === undefined ? undefined : parse(NAVIGATOR_SOURCE, raw), facts.images);
		if ("skipped" in found) out.skipped.push(found.skipped);
		else {
			out.banner = found.banner;
			out.copies.push(found.banner);
		}
		out.files.set(at(NAVIGATOR_SOURCE), json(navigatorSettings(out.banner)));
	}
	const appearance = adaptAppearance(parse("appearance.json", config.texts.get("appearance.json") ?? "{}"), themes, snippets, (c) =>
		out.changes.push(`appearance.json: ${c}`),
	);
	out.files.set(at("appearance.json"), json(appearance));
	const shipped = ["manabi", ...plugins, ...vendored];
	out.files.set(at(SOURCE_PLUGIN_LIST), json(shipped));
	const hotkeys = config.texts.get(HOTKEYS);
	if (hotkeys !== undefined) {
		const sourcePlugins = sourcePluginIds(config.texts.get(SOURCE_PLUGIN_LIST));
		const adapted = adaptHotkeys(parse(HOTKEYS, hotkeys), sourcePlugins, shipped, (c) => out.changes.push(`${HOTKEYS}: ${c}`));
		out.files.set(at(HOTKEYS), json(adapted));
	}
	for (const [rel, text] of out.files) {
		if (!rel.endsWith(".json")) continue;
		const findings = settingsFindings(JSON.parse(text));
		if (findings.length > 0) throw new Error(`${rel} still holds values the demo must not ship:\n${findings.join("\n")}`);
	}
	out.copies.sort();
	return out;
}

function sourcePluginIds(text: string | undefined): string[] {
	const value: unknown = JSON.parse(text ?? "[]");
	return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function isHotkeyList(value: unknown): boolean {
	return Array.isArray(value) && value.every(isHotkey);
}

/**
 * Hotkeys of core commands and of shipped plugins; a command of a source
 * plugin the demo does not ship (or an allowlisted one left out) is removed.
 * A command id is `<plugin id>:<command>`. Throws unless every entry is a
 * list of Obsidian hotkeys (modifiers and a short key name), so nothing else
 * can travel in this file.
 */
export function adaptHotkeys(
	source: Record<string, unknown>,
	sourcePlugins: readonly string[],
	shipped: readonly string[],
	note: (change: string) => void,
): Record<string, unknown> {
	const plugins = new Set([...sourcePlugins, ...PLUGINS, ...VENDORED_PLUGINS]);
	const out: Record<string, unknown> = {};
	for (const [command, keys] of Object.entries(source)) {
		if (!isHotkeyList(keys)) throw new Error(`${CONFIG_DIR}/${HOTKEYS}: ${command} is not a list of hotkeys`);
		const owner = command.split(":")[0] ?? "";
		if (plugins.has(owner) && !shipped.includes(owner)) note(`${command} removed (plugin not shipped)`);
		else out[command] = keys;
	}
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
 * What `adaptPluginData` adapts to. Spaced Repetition keeps its review data in
 * the notes; the demo also resets the author's bury state (`buryDate`,
 * `buryList`).
 */
export interface AdaptContext {
	facts: DemoFacts;
	/** The shipped themes. */
	themes: readonly string[];
	note: (change: string) => void;
}

/** A plugin's settings adapted to the demo vault; unknown plugins keep theirs. */
export function adaptPluginData(id: string, data: Record<string, unknown>, ctx: AdaptContext): Record<string, unknown> {
	switch (id) {
		case "obsidian-spaced-repetition":
			return adaptSpacedRepetition(data, ctx);
		case "homepage":
			return adaptHomepage(data, ctx);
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
	if ("buryDate" in out) setChanged(out, "buryDate", "", ctx.note);
	if ("buryList" in out) setChanged(out, "buryList", [], ctx.note);
	const settings = { ...record(data["settings"]) };
	setChanged(settings, "flashcardTags", [`#${ctx.facts.flashcardTag}`], ctx.note);
	setChanged(settings, "singleLineCardSeparator", DEFAULT_SEPARATORS.oneWay, ctx.note);
	setChanged(settings, "singleLineReversedCardSeparator", DEFAULT_SEPARATORS.bothWays, ctx.note);
	setChanged(settings, "tagsToReview", reviewTagsOf(settings, ctx.facts), ctx.note);
	return { ...out, settings };
}

function reviewTagsOf(settings: Record<string, unknown>, facts: DemoFacts): string[] {
	if (facts.reviewTag !== null) return [`#${facts.reviewTag}`];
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

const MODIFIERS = new Set(["Mod", "Ctrl", "Meta", "Shift", "Alt"]);
const KEY_NAME = /^\S{1,16}$/u;

/**
 * An Obsidian hotkey (`hotkeys.json`, and plugins that store their own the
 * same way): modifiers, a short key name and only boolean flags besides
 * (Another Quick Switcher's `hideHotkeyGuide`). Its `key` is no secret.
 */
function isHotkey(value: unknown): boolean {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const { modifiers, key, ...flags } = value as Record<string, unknown>;
	const mods = Array.isArray(modifiers) && modifiers.every((m) => typeof m === "string" && MODIFIERS.has(m));
	return mods && typeof key === "string" && KEY_NAME.test(key) && Object.values(flags).every((f) => typeof f === "boolean");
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
	if (underHashKey && HEX_DIGEST.test(value)) return [];
	return textFindings(value).map((f) => `${at}: ${f}`);
}

/**
 * Values a shipped settings file must not hold: a value under a secret-like
 * key, an absolute or `file:` path, an email address, or a string shaped like
 * a token (a lowercase hex digest under a `…Hash`/`…Hashes` key is a content
 * hash and passes; an Obsidian hotkey's `key` is a key name and passes).
 * Paths in the result are JSON paths.
 */
export function settingsFindings(value: unknown, at = "$", underHashKey = false): string[] {
	if (typeof value === "string") return stringFindings(value, at, underHashKey);
	if (Array.isArray(value)) return value.flatMap((v, i) => settingsFindings(v, `${at}[${i}]`, underHashKey));
	if (typeof value !== "object" || value === null || isHotkey(value)) return [];
	return Object.entries(value).flatMap(([k, v]) => {
		const here = `${at}.${k}`;
		const secret = isSecretKey(k) && hasValue(v);
		return [...(secret ? [`${here}: secret-like key with a value`] : []), ...settingsFindings(v, here, HASH_KEY.test(k))];
	});
}

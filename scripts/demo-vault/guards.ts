/**
 * Guards on a built demo vault: notes, settings and the allowlisted theme,
 * snippet and plugin files only; images only when a note embeds or links
 * them and never from a banner or cover folder; no PDF; no banners, demo tag
 * or old-schema tags; frontmatter that parses; links only to notes and
 * images in the vault. The build refuses to write a vault with problems; the
 * tests run the same checks on the committed `manabi-demo/`. Dev-only.
 */

import path from "node:path";
import YAML from "yaml";
import { nk } from "../../src/core/text";
import { CONFIG_DIR, PLUGINS, SNIPPETS, THEMES, VENDORED_PLUGINS, settingsFindings } from "./config";
import { ImageIndex, deniedReason, extensionOf, inExcludedFolder, isImageFile } from "./images";
import { fenceMask } from "./markdown";
import { NAVIGATOR_ID, navigatorBanners } from "./navigator";
import { RELEASES } from "./vendor";
import { isPlainRelative } from "./safefs";
import { NOTICES_FILE } from "./notices";

const TEXT_FILE = /(?:\.md|\.json|^\.gitignore)$/;
const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/;
const WIKILINK = /!?\[\[([^\]\n]+?)\]\]/g;
const MD_LINK = /!?\[[^\]\n]*\]\(\s*(<[^>\n]+>|[^)\s]+)[^)\n]*\)/g;
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const FORBIDDEN_TEXT = ["banner:", "kinko/demo", "nihongo/", "gakushuu/", "goishuu/"];
/** Files without frontmatter by design. */
const NO_FRONTMATTER = new Set(["README.md", NOTICES_FILE]);
const MANABI_PLUGIN = "manabi";

/** Third-party files copied as they are: allowlisted theme, snippet and plugin files. Their content is not checked. */
function isThirdParty(rel: string): boolean {
	const parts = rel.split("/");
	if (parts[0] !== CONFIG_DIR) return false;
	if (parts.length === 4 && parts[1] === "themes") return THEMES.includes(parts[2] ?? "") && ["theme.css", "manifest.json"].includes(parts[3] ?? "");
	if (parts.length === 3 && parts[1] === "snippets") return SNIPPETS.some((s) => parts[2] === `${s}.css`);
	if (parts.length === 4 && parts[1] === "plugins") {
		const id = parts[2] ?? "";
		const file = parts[3] ?? "";
		if (id === MANABI_PLUGIN) return ["main.js", "manifest.json", "styles.css"].includes(file);
		const release = RELEASES.find((r) => r.id === id);
		if (release !== undefined) return file in release.files;
		return PLUGINS.includes(id) && ["main.js", "manifest.json", "styles.css"].includes(file);
	}
	return false;
}

/** A file of a pinned plugin release (`.obsidian/plugins/<id>/<release file>`). */
function isPinnedRelease(rel: string): boolean {
	const parts = rel.split("/");
	const release = RELEASES.find((r) => r.id === parts[2]);
	return parts.length === 4 && parts[0] === CONFIG_DIR && parts[1] === "plugins" && release !== undefined && parts[3] !== "data.json" && (parts[3] ?? "") in release.files;
}

/** Plugin settings: Manabi's and the allowlisted plugins' `data.json`. */
function isPluginSettings(rel: string): boolean {
	const parts = rel.split("/");
	return parts.length === 4 && parts[0] === CONFIG_DIR && parts[1] === "plugins" && parts[3] === "data.json" && [MANABI_PLUGIN, ...PLUGINS, ...VENDORED_PLUGINS].includes(parts[2] ?? "");
}

function kindProblem(rel: string): string | null {
	if (!isPlainRelative(rel)) return `${rel}: an unsafe path`;
	const denied = deniedReason(rel);
	if (denied !== null) return `${rel}: denied: ${denied}`;
	const name = path.posix.basename(rel);
	if (extensionOf(name) === "pdf") return `${rel}: a PDF`;
	if (isImageFile(name)) return inExcludedFolder(rel) ? `${rel}: an image from a banner or cover folder` : null;
	if (isThirdParty(rel) || isPluginSettings(rel)) return null;
	const thirdPartyFolder = ["plugins", "themes", "snippets"].some((f) => rel.startsWith(`${CONFIG_DIR}/${f}/`));
	if (thirdPartyFolder) return `${rel}: not an allowlisted theme, snippet or plugin file`;
	return TEXT_FILE.test(name) ? null : `${rel}: not a note, a settings file or an image`;
}

function fileProblems(rel: string, text: string, notes: ReadonlySet<string>, images: ImageIndex, templates: string): string[] {
	const kind = kindProblem(rel);
	if (kind !== null) return [kind];
	// Files of a pinned release (vendor.ts) are checked by their SHA-256, not scanned: their UI strings name "keys".
	const scanned = rel.startsWith(`${CONFIG_DIR}/`) && rel.endsWith(".json") && !isPinnedRelease(rel);
	const settings = scanned ? settingsProblems(rel, text) : [];
	if (isThirdParty(rel) || isImageFile(rel)) return settings;
	const problems = [...settings, ...FORBIDDEN_TEXT.filter((t) => text.includes(t)).map((t) => `${rel}: contains “${t}”`)];
	// Templates start with Manabi's help comment and show example links; they are not notes.
	if (!rel.endsWith(".md") || isTemplate(rel, templates)) return problems;
	return [...problems, ...frontmatterProblems(rel, text), ...linkProblems(rel, text, notes, images)];
}

function isTemplate(rel: string, templates: string): boolean {
	return templates !== "" && rel.startsWith(`${templates}/`);
}

function frontmatterProblems(rel: string, text: string): string[] {
	const m = FRONTMATTER.exec(text);
	if (m === null) return NO_FRONTMATTER.has(rel) ? [] : [`${rel}: no frontmatter`];
	try {
		const fm: unknown = YAML.parse(m[1] ?? "");
		return typeof fm === "object" && fm !== null && !Array.isArray(fm) ? [] : [`${rel}: frontmatter is not a map`];
	} catch (e) {
		return [`${rel}: frontmatter does not parse (${e instanceof Error ? e.message : String(e)})`];
	}
}

/** Lines outside fences. */
function proseLines(text: string): string[] {
	const lines = text.split("\n");
	const mask = fenceMask(lines);
	return lines.filter((_l, i) => !mask[i]);
}

/** Link targets (file part) outside fences. */
export function linkTargets(text: string): string[] {
	return proseLines(text).flatMap((line) =>
		[...line.matchAll(WIKILINK)].map((m) => ((m[1] ?? "").split(/\\?\|/)[0] ?? "").split("#")[0]?.trim() ?? ""),
	);
}

/** Vault paths of Markdown link and embed destinations that are not URLs, outside fences. */
function markdownTargets(text: string): string[] {
	return proseLines(text).flatMap((line) =>
		[...line.matchAll(MD_LINK)]
			.map((m) => (m[1] ?? "").replace(/^<|>$/g, ""))
			.filter((t) => !URL_SCHEME.test(t) && !t.startsWith("#"))
			.map((t) => {
				try {
					return decodeURI(t.split("#")[0] ?? "");
				} catch {
					return t;
				}
			}),
	);
}

function linkProblems(rel: string, text: string, notes: ReadonlySet<string>, images: ImageIndex): string[] {
	const resolves = (target: string): boolean => {
		if (isImageFile(target)) return images.resolve(target, rel, "wiki") !== null;
		const key = target.replace(/\.md$/i, "");
		return notes.has(nk(path.posix.basename(key)));
	};
	return linkTargets(text)
		.filter((target) => target !== "" && !resolves(target))
		.map((target) => `${rel}: link to missing note “${target}”`);
}

/** Settings files below the config folder: no secrets, absolute paths or email addresses (config.ts). */
function settingsProblems(rel: string, text: string): string[] {
	try {
		return settingsFindings(JSON.parse(text)).map((f) => `${rel}: ${f}`);
	} catch (e) {
		return [`${rel}: JSON does not parse (${e instanceof Error ? e.message : String(e)})`];
	}
}

/** Notebook Navigator's banner images, from its settings in `files`. */
function bannerImages(files: ReadonlyMap<string, string>): string[] {
	const text = files.get(`${CONFIG_DIR}/plugins/${NAVIGATOR_ID}/data.json`);
	if (text === undefined) return [];
	try {
		return navigatorBanners(JSON.parse(text));
	} catch {
		return [];
	}
}

/**
 * Every problem of the vault (vault-relative path → content, plus `copies`,
 * paths copied from the source unread, and `assets`, paths written as bytes
 * unread); empty when it is clean. `templates` is Manabi's template folder.
 * Image links resolve as Obsidian resolves them (images.ts); an image no note
 * resolves to, and that is no Notebook Navigator banner, is a problem, as is
 * a banner the vault lacks.
 */
export function vaultProblems(files: ReadonlyMap<string, string>, templates: string, copies: readonly string[] = [], assets: readonly string[] = []): string[] {
	const unread = [...copies, ...assets];
	const paths = [...files.keys(), ...unread];
	const notes = new Set(paths.filter((p) => p.endsWith(".md")).map((p) => nk(path.posix.basename(p, ".md"))));
	const imagePaths = paths.filter((p) => isImageFile(p) && isPlainRelative(p));
	const images = new ImageIndex(imagePaths);
	const problems = [
		...[...files.entries()].flatMap(([rel, text]) => fileProblems(rel, text, notes, images, templates)),
		...unread.flatMap((rel) => {
			const kind = kindProblem(rel);
			return kind === null ? [] : [kind];
		}),
	];
	for (const [rel, text] of files) {
		if (rel.endsWith(".md") && !isTemplate(rel, templates)) for (const t of markdownTargets(text)) if (isImageFile(t)) images.resolve(t, rel, "markdown");
	}
	const banners = bannerImages(files);
	const used = new Set([...images.used(), ...banners]);
	const unused = imagePaths.filter((p) => !used.has(p) && !inExcludedFolder(p) && deniedReason(p) === null);
	const missing = banners.filter((b) => !imagePaths.includes(b));
	return [
		...problems,
		...unused.map((p) => `${p}: an image no note embeds or links`),
		...missing.map((b) => `${b}: Notebook Navigator's banner is not in the vault`),
	];
}

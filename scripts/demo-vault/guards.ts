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
import { CONFIG_DIR, LOGO_FOLDER, PLUGINS, SNIPPETS, THEMES } from "./config";
import { extensionOf, inExcludedFolder, isImageFile } from "./images";
import { fenceMask } from "./markdown";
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
		return PLUGINS.includes(id) && ["main.js", "manifest.json", "styles.css"].includes(file);
	}
	return false;
}

/** Plugin settings: Manabi's and the allowlisted plugins' `data.json`. */
function isPluginSettings(rel: string): boolean {
	const parts = rel.split("/");
	return parts.length === 4 && parts[0] === CONFIG_DIR && parts[1] === "plugins" && parts[3] === "data.json" && [MANABI_PLUGIN, ...PLUGINS].includes(parts[2] ?? "");
}

function kindProblem(rel: string): string | null {
	const name = path.posix.basename(rel);
	if (extensionOf(name) === "pdf") return `${rel}: a PDF`;
	if (isImageFile(name)) return inExcludedFolder(rel) ? `${rel}: an image from a banner or cover folder` : null;
	if (rel === `${LOGO_FOLDER}/.gitkeep` || isThirdParty(rel) || isPluginSettings(rel)) return null;
	const thirdPartyFolder = ["plugins", "themes", "snippets"].some((f) => rel.startsWith(`${CONFIG_DIR}/${f}/`));
	if (thirdPartyFolder) return `${rel}: not an allowlisted theme, snippet or plugin file`;
	return TEXT_FILE.test(name) ? null : `${rel}: not a note, a settings file or an image`;
}

function fileProblems(rel: string, text: string, names: ReadonlySet<string>, templates: string): string[] {
	const kind = kindProblem(rel);
	if (kind !== null) return [kind];
	if (isThirdParty(rel) || isImageFile(rel)) return [];
	const problems = FORBIDDEN_TEXT.filter((t) => text.includes(t)).map((t) => `${rel}: contains “${t}”`);
	// Templates start with Manabi's help comment and show example links; they are not notes.
	if (!rel.endsWith(".md") || isTemplate(rel, templates)) return problems;
	return [...problems, ...frontmatterProblems(rel, text), ...linkProblems(rel, text, names)];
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

function linkProblems(rel: string, text: string, names: ReadonlySet<string>): string[] {
	const resolves = (target: string): boolean => {
		const key = isImageFile(target) ? target : target.replace(/\.md$/i, "");
		return names.has(nk(key)) || names.has(nk(path.posix.basename(key)));
	};
	return linkTargets(text)
		.filter((target) => target !== "" && !resolves(target))
		.map((target) => `${rel}: link to missing note “${target}”`);
}

/** Images no note embeds or links: by name or vault path (wiki) or vault path (Markdown). */
function unreferencedImages(paths: readonly string[], files: ReadonlyMap<string, string>, templates: string): string[] {
	const refs = new Set<string>();
	for (const [rel, text] of files) {
		if (!rel.endsWith(".md") || isTemplate(rel, templates)) continue;
		for (const t of [...linkTargets(text), ...markdownTargets(text)]) refs.add(nk(t.replace(/^\/+/, "")));
	}
	return paths
		.filter((p) => isImageFile(p) && !refs.has(nk(p)) && !refs.has(nk(path.posix.basename(p))))
		.map((p) => `${p}: an image no note embeds or links`);
}

/**
 * Every problem of the vault (vault-relative path → content, plus `copies`,
 * paths copied from the source unread); empty when it is clean. `templates`
 * is Manabi's template folder.
 */
export function vaultProblems(files: ReadonlyMap<string, string>, templates: string, copies: readonly string[] = []): string[] {
	const paths = [...files.keys(), ...copies];
	const notes = paths.filter((p) => p.endsWith(".md")).map((p) => nk(path.posix.basename(p, ".md")));
	const images = paths.filter(isImageFile).flatMap((p) => [nk(p), nk(path.posix.basename(p))]);
	const names = new Set([...notes, ...images]);
	return [
		...[...files.entries()].flatMap(([rel, text]) => fileProblems(rel, text, names, templates)),
		...copies.flatMap((rel) => {
			const kind = kindProblem(rel);
			return kind === null ? [] : [kind];
		}),
		...unreferencedImages(paths, files, templates),
	];
}

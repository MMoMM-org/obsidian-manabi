/**
 * Markdown helpers of the user docs check (spec 004 ADR-4,
 * test/docs/user-docs.test.ts): links, images and headings as GitHub
 * renders them, link resolution against the repo, and the image registry's
 * drift. Code (fenced blocks, inline spans) never counts as a link or heading.
 *
 * Supported: inline links and images (link text with one level of nested
 * brackets, so linked images too; titles in "", '' or ()), reference
 * definitions `[label]: target` (each one counts as a link) and reference
 * images `![alt][label]` / `![alt][]`. Not supported: autolinks (`<https://…>`,
 * bare URLs), HTML `<a>` / `<img>`, shortcut reference images `![label]`.
 */

import path from "node:path";

/** Where the README's images live: the published files on `main` (ADR-8). */
export const README_IMAGE_BASE = "https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/";
/** The repo's own GitHub addresses on `main`; links to them are checked like relative ones. */
const REPO_ADDRESS = /^https:\/\/github\.com\/MMoMM-org\/obsidian-manabi\/(?:blob|tree)\/main\//;
const README_IMAGE = /^https:\/\/raw\.githubusercontent\.com\/MMoMM-org\/obsidian-manabi\/main\/docs\/images\/([a-z0-9-]+)\.png$/;
const DOCS_IMAGE = /^(?:\.\/)?(?:docs\/)?images\/([a-z0-9-]+)\.png$/;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
/** A code span; its body never crosses a blank line. */
const INLINE_CODE = /(`+)(?!`)(?:[^\n]|\n(?![ \t]*\n))*?(?<!`)\1(?!`)/g;
/** Bracketed text with at most one level of nested brackets. */
const TEXT = String.raw`\[((?:[^\[\]]|\[[^\[\]]*\])*)\]`;
/** `(target)`, `(<target with spaces>)` or `(target "title")`, title also in '' or (). */
const TARGET = String.raw`\(\s*(<[^>]*>|[^\s)]*)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)`;
const LINK = new RegExp(String.raw`(?<!!)${TEXT}${TARGET}`, "g");
const IMAGE = new RegExp(String.raw`!${TEXT}${TARGET}`, "g");
/** `[label]: target` at a line start; footnotes (`[^1]:`) excluded. */
const DEFINITION = /^ {0,3}\[(?!\^)([^\]]+)\]:[ \t]*(?:\n[ \t]*)?(<[^>\n]*>|\S+)/gm;
/** `![alt][label]` or `![alt][]`. */
const REFERENCE_IMAGE = new RegExp(String.raw`!${TEXT}\[([^\[\]]*)\]`, "g");
const HEADING = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export interface MdLink {
	text: string;
	target: string;
}

export interface MdImage {
	alt: string;
	src: string;
}

/** The files a link may point at, by repo-relative posix path. */
export interface RepoView {
	/** A file or folder exists. */
	exists(repoPath: string): boolean;
	/** A file's text; null for a folder or a missing file. */
	read(repoPath: string): string | null;
}

export interface RegistryDrift {
	/** Registry names no page references. */
	unreferenced: string[];
	/** Referenced names the registry does not have. */
	unregistered: string[];
	/** Registry names without a PNG. */
	missingFiles: string[];
	/** PNGs no page references. */
	unusedFiles: string[];
}

/** The Markdown with fenced code blocks and inline code spans blanked out. */
export function stripCode(markdown: string): string {
	return blankFences(markdown).replace(INLINE_CODE, "");
}

/** The anchor GitHub gives a heading (github-slugger, without the duplicate suffix). */
export function githubSlug(heading: string): string {
	const text = heading
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/<[^>]+>/g, "")
		.replace(/[`*]/g, "")
		// Emphasis underscores sit at word edges; snake_case keeps its own.
		.replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
		.trim();
	return text
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
		.replace(/ /g, "-");
}

/** The anchors of the page's ATX headings, in order; a duplicate gets the first unused -1, -2, … (github-slugger). */
export function headingSlugs(markdown: string): string[] {
	const occurrences = new Map<string, number>();
	const slugs: string[] = [];
	for (const line of blankFences(markdown).split("\n")) {
		const heading = HEADING.exec(line)?.[1];
		if (heading === undefined) continue;
		const base = githubSlug(heading);
		let slug = base;
		while (occurrences.has(slug)) {
			const count = (occurrences.get(base) ?? 0) + 1;
			occurrences.set(base, count);
			slug = `${base}-${count}`;
		}
		occurrences.set(slug, 0);
		slugs.push(slug);
	}
	return slugs;
}

/** The inline links outside code (images excluded), then the reference definitions (label as text). */
export function markdownLinks(markdown: string): MdLink[] {
	const text = stripCode(markdown);
	const inline = [...text.matchAll(LINK)].map((m) => ({ text: m[1] ?? "", target: unwrap(m[2] ?? "") }));
	const defined = [...text.matchAll(DEFINITION)].map((m) => ({ text: m[1] ?? "", target: unwrap(m[2] ?? "") }));
	return [...inline, ...defined];
}

/** The Markdown images outside code, with their alt text: inline ones, then reference ones that resolve. */
export function markdownImages(markdown: string): MdImage[] {
	const text = stripCode(markdown);
	const definitions = new Map<string, string>();
	for (const m of text.matchAll(DEFINITION)) {
		const label = normalLabel(m[1] ?? "");
		if (!definitions.has(label)) definitions.set(label, unwrap(m[2] ?? ""));
	}
	const inline = [...text.matchAll(IMAGE)].map((m) => ({ alt: m[1] ?? "", src: unwrap(m[2] ?? "") }));
	const referenced = [...text.matchAll(REFERENCE_IMAGE)].flatMap((m) => {
		const alt = m[1] ?? "";
		const src = definitions.get(normalLabel(m[2] || alt));
		return src === undefined ? [] : [{ alt, src }];
	});
	return [...inline, ...referenced];
}

/** A target without a scheme or a protocol-relative host: a path or an anchor. */
export function isRelative(target: string): boolean {
	return !SCHEME.test(target) && !target.startsWith("//");
}

/**
 * Every link on the page `from` whose file or heading does not exist, as
 * "<from>: <target> (<why>)". Relative links and the repo's own `main`
 * addresses are checked; other web links are not.
 */
export function brokenLinks(from: string, markdown: string, repo: RepoView): string[] {
	const broken: string[] = [];
	for (const { target } of markdownLinks(markdown)) {
		const local = REPO_ADDRESS.test(target) ? `/${target.replace(REPO_ADDRESS, "")}` : isRelative(target) ? target : null;
		if (local === null) continue;
		const problem = linkProblem(from, local, repo);
		if (problem !== null) broken.push(`${from}: ${target} (${problem})`);
	}
	return broken;
}

/** The shot name of a README image address on `main`; null for anything else. */
export function readmeImageName(src: string): string | null {
	return README_IMAGE.exec(src)?.[1] ?? null;
}

/** The shot name of a docs image: `images/<name>.png` (from docs/), `docs/images/<name>.png` or the README address. */
export function shotNameOf(src: string): string | null {
	return readmeImageName(src) ?? DOCS_IMAGE.exec(src)?.[1] ?? null;
}

/** How the screenshot registry, the docs' image references and the PNG files disagree. */
export function registryDrift(sets: { registry: readonly string[]; referenced: readonly string[]; files: readonly string[] }, unreferencedExceptions: ReadonlySet<string> = new Set()): RegistryDrift {
	const registry = new Set(sets.registry);
	const referenced = new Set(sets.referenced);
	const files = new Set(sets.files);
	const unused = (name: string) => !referenced.has(name) && !unreferencedExceptions.has(name);
	return {
		unreferenced: [...registry].filter(unused),
		unregistered: [...referenced].filter((name) => !registry.has(name)),
		missingFiles: [...registry].filter((name) => !files.has(name)),
		unusedFiles: [...files].filter(unused),
	};
}

/**
 * The text under the ATX heading `heading` (exact text), up to the next
 * heading of the same or a higher level; null when the page has no such
 * heading. Headings inside fenced code do not count.
 */
export function sectionOf(markdown: string, heading: string): string | null {
	const lines = markdown.split("\n");
	const blanked = blankFences(markdown).split("\n");
	const levelAt = (i: number) => (HEADING.test(blanked[i] ?? "") ? /^ {0,3}(#+)/.exec(blanked[i] ?? "")?.[1]?.length ?? null : null);
	const start = blanked.findIndex((line) => HEADING.exec(line)?.[1] === heading);
	const level = start === -1 ? null : levelAt(start);
	if (level === null) return null;
	let end = start + 1;
	while (end < lines.length && (levelAt(end) ?? Infinity) > level) end++;
	return lines.slice(start + 1, end).join("\n");
}

/** The names `text` does not contain. */
export function missingNames(names: readonly string[], text: string): string[] {
	return names.filter((name) => !text.includes(name));
}

// ── Internals ─────────────────────────────────────────────────────────

/** Reference labels match case-insensitively, with whitespace collapsed. */
function normalLabel(label: string): string {
	return label.trim().replace(/\s+/g, " ").toLowerCase();
}

function unwrap(target: string): string {
	return target.startsWith("<") && target.endsWith(">") ? target.slice(1, -1) : target;
}

/** Fenced blocks blanked line by line; a heading keeps its inline code text for the slug. */
function blankFences(markdown: string): string {
	const lines = markdown.split("\n");
	let fence: string | null = null;
	return lines
		.map((line) => {
			const opening = FENCE.exec(line)?.[1];
			if (fence === null) {
				if (opening === undefined) return line;
				fence = opening;
				return "";
			}
			if (opening !== undefined && opening[0] === fence[0] && opening.length >= fence.length && line.trim() === opening) fence = null;
			return "";
		})
		.join("\n");
}

/** Why a local link (relative to `from`, or `/`-rooted) does not resolve; null when it does. */
function linkProblem(from: string, local: string, repo: RepoView): string | null {
	const hash = local.indexOf("#");
	const pathPart = hash === -1 ? local : local.slice(0, hash);
	const anchor = hash === -1 ? null : local.slice(hash + 1);
	const file = pathPart === "" ? from : resolvePath(from, pathPart);
	if (file === null || !repo.exists(file)) return "no such file";
	if (anchor === null || anchor === "" || !file.endsWith(".md")) return null;
	const text = repo.read(file);
	return text !== null && headingSlugs(text).includes(safeDecode(anchor)) ? null : "no such heading";
}

/** The repo path of `target` seen from the page `from`; null when it leaves the repo. */
function resolvePath(from: string, target: string): string | null {
	const decoded = safeDecode(target);
	const joined = decoded.startsWith("/") ? decoded.slice(1) : path.posix.join(path.posix.dirname(from), decoded);
	const normal = path.posix.normalize(joined).replace(/\/+$/, "");
	return normal.startsWith("..") ? null : normal;
}

/** `text` percent-decoded; unchanged when it is not valid percent-encoding. */
export function safeDecode(text: string): string {
	try {
		return decodeURIComponent(text);
	} catch {
		return text;
	}
}

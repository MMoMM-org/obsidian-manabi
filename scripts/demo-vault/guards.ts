/**
 * Guards on a built demo vault: text files only, no banners, no demo tag, no
 * old-schema tags, frontmatter that parses, and links only to notes in the
 * vault. The build refuses to write a vault with problems; the tests run the
 * same checks on the committed `manabi-demo/`. Dev-only.
 */

import path from "node:path";
import YAML from "yaml";
import { nk } from "../../src/core/text";
import { fenceMask } from "./markdown";

const ALLOWED_FILE = /(?:\.md|\.json|^\.gitignore)$/;
const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/;
const WIKILINK = /!?\[\[([^\]\n]+?)\]\]/g;
const FORBIDDEN_TEXT = ["banner:", "kinko/demo", "nihongo/", "gakushuu/", "goishuu/"];
/** Files without frontmatter by design. */
const NO_FRONTMATTER = new Set(["README.md"]);

function fileProblems(rel: string, text: string, names: ReadonlySet<string>, templates: string): string[] {
	if (!ALLOWED_FILE.test(path.posix.basename(rel))) return [`${rel}: not a Markdown, JSON or .gitignore file`];
	const problems = FORBIDDEN_TEXT.filter((t) => text.includes(t)).map((t) => `${rel}: contains “${t}”`);
	// Templates start with Manabi's help comment and show example links; they are not notes.
	if (!rel.endsWith(".md") || (templates !== "" && rel.startsWith(`${templates}/`))) return problems;
	return [...problems, ...frontmatterProblems(rel, text), ...linkProblems(rel, text, names)];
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

/** Link targets (file part) outside fences. */
export function linkTargets(text: string): string[] {
	const lines = text.split("\n");
	const mask = fenceMask(lines);
	return lines.flatMap((line, i) =>
		mask[i] ? [] : [...line.matchAll(WIKILINK)].map((m) => ((m[1] ?? "").split(/\\?\|/)[0] ?? "").split("#")[0]?.trim() ?? ""),
	);
}

function linkProblems(rel: string, text: string, names: ReadonlySet<string>): string[] {
	return linkTargets(text)
		.filter((target) => target !== "" && !names.has(nk(target.replace(/\.md$/i, "").split("/").pop() ?? "")))
		.map((target) => `${rel}: link to missing note “${target}”`);
}

/** Every problem of the vault (vault-relative path → content); empty when it is clean. `templates` is Manabi's template folder. */
export function vaultProblems(files: ReadonlyMap<string, string>, templates: string): string[] {
	const names = new Set([...files.keys()].filter((p) => p.endsWith(".md")).map((p) => nk(path.posix.basename(p, ".md"))));
	return [...files.entries()].flatMap(([rel, text]) => fileProblems(rel, text, names, templates));
}

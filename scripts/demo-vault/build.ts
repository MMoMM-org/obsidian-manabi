/**
 * The demo-vault build (scripts/README.md, "build-demo-vault"): reads the
 * Markdown notes of the source vault (never its `.obsidian/`, never other
 * files), converts every note tagged `kinko/demo` and writes the vault. The
 * pure part (`buildDemoVault`) is deterministic: same input, same files.
 */

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { nfc, nk } from "../../src/core/text";
import { convertNote } from "./convert";
import { vaultProblems } from "./guards";
import { DEMO_TAG, demoSet, tagsOf, targetKind, type OldNote, type TargetKind } from "./legacy";
import { Counter } from "./report";
import { PLUGIN_FILES, defaultTemplates, demoSettings, scaffoldFiles, yamlPort } from "./vault";

export interface BuildResult {
	/** Vault-relative path → text, sorted by path. */
	files: Map<string, string>;
	/** Converted notes per target kind. */
	kinds: Record<TargetKind, number>;
	counts: Counter;
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;
const SKIPPED_DIR = /^\./;

/** Path, title, frontmatter and body of a source note; `null` without frontmatter. */
export function parseNote(notePath: string, raw: string): OldNote | null {
	const text = nfc(raw.replace(/\r\n/g, "\n"));
	const m = FRONTMATTER.exec(text);
	if (m === null) return null;
	const fm: unknown = YAML.parse(m[1] ?? "");
	if (typeof fm !== "object" || fm === null || Array.isArray(fm)) return null;
	const title = path.posix.basename(notePath, ".md");
	return { path: nfc(notePath), title: nfc(title), fm: fm as Record<string, unknown>, body: text.slice(m[0].length) };
}

function byPath(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

/** Converts the demo notes of `sources` (vault-relative `.md` path → text), adds the vault's own files; throws on a guard problem. */
export function buildDemoVault(sources: ReadonlyMap<string, string>): BuildResult {
	const notes = [...sources.entries()]
		.sort(([a], [b]) => byPath(a, b))
		.map(([p, text]) => parseNote(p, text))
		.filter((n): n is OldNote => n !== null && tagsOf(n.fm).includes(DEMO_TAG));
	const settings = demoSettings();
	const templates = defaultTemplates();
	const counts = new Counter();
	const env = { settings, templates, yaml: yamlPort, counts, demo: demoSet(notes) };
	const files = scaffoldFiles(settings, templates, yamlPort);
	const kinds: Record<TargetKind, number> = { vocab: 0, grammar: 0, collection: 0, note: 0, book: 0, chapter: 0, plain: 0 };
	for (const note of notes) {
		const out = convertNote(note, env);
		if ([...files.keys()].some((p) => nk(p) === nk(out.path))) throw new Error(`${note.path}: ${out.path} is written twice`);
		files.set(out.path, out.text);
		kinds[targetKind(note)]++;
	}
	const problems = vaultProblems(files, settings.folders.templates);
	if (problems.length > 0) throw new Error(`The demo vault has problems:\n${problems.join("\n")}`);
	return { files: new Map([...files.entries()].sort(([a], [b]) => byPath(a, b))), kinds, counts };
}

/** Every `.md` file of the vault outside dot folders (so never `.obsidian/`), by NFC vault-relative path. */
export async function readSourceVault(root: string): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	async function walk(dir: string, rel: string): Promise<void> {
		for (const entry of await readdir(dir, { withFileTypes: true })) {
			const relPath = rel === "" ? entry.name : `${rel}/${entry.name}`;
			if (entry.isDirectory() && !SKIPPED_DIR.test(entry.name)) await walk(path.join(dir, entry.name), relPath);
			else if (entry.isFile() && entry.name.endsWith(".md")) out.set(nfc(relPath), await readFile(path.join(dir, entry.name), "utf8"));
		}
	}
	await walk(root, "");
	return out;
}

/** Empties `target` except the hand-copied plugin files, then writes `files`. */
export async function writeVault(target: string, files: ReadonlyMap<string, string>): Promise<void> {
	await mkdir(target, { recursive: true });
	const keep = new Map<string, Buffer>();
	for (const rel of PLUGIN_FILES) {
		const file = path.join(target, ...rel.split("/"));
		if (existsSync(file)) keep.set(rel, await readFile(file));
	}
	for (const entry of await readdir(target)) await rm(path.join(target, entry), { recursive: true, force: true });
	for (const [rel, content] of [...keep.entries(), ...files.entries()]) {
		const file = path.join(target, ...rel.split("/"));
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(file, content);
	}
}

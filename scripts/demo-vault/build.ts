/**
 * The demo-vault build (scripts/README.md, "build-demo-vault"): reads the
 * Markdown notes of the source vault (never its `.obsidian/`, never other
 * files), converts every note tagged `kinko/demo` and writes the vault. The
 * pure part (`buildDemoVault`) is deterministic: same input, same files.
 */

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { nfc, nk } from "../../src/core/text";
import { convertNote } from "./convert";
import { vaultProblems } from "./guards";
import { DEMO_TAG, demoSet, tagsOf, targetKind, type OldNote, type TargetKind } from "./legacy";
import { Counter } from "./report";
import { PLUGIN_DIR, PLUGIN_FILES, README_TITLE, defaultTemplates, demoSettings, scaffoldFiles, yamlPort } from "./vault";

export interface BuildResult {
	/** Vault-relative path → text, sorted by path. */
	files: Map<string, string>;
	/** Converted notes per target kind. */
	kinds: Record<TargetKind, number>;
	counts: Counter;
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;
const SKIPPED_DIR = /^\./;
/** The directory holding package.json. */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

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

/** `p` absolute with symlinks resolved; a missing tail is appended to its nearest existing ancestor. */
async function canonical(p: string): Promise<string> {
	const abs = path.resolve(p);
	try {
		return await realpath(abs);
	} catch {
		const parent = path.dirname(abs);
		return parent === abs ? abs : path.join(await canonical(parent), path.basename(abs));
	}
}

/** True when `inner` is `outer` or below it. */
function isWithin(outer: string, inner: string): boolean {
	const rel = path.relative(outer, inner);
	return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

async function readText(file: string): Promise<string | null> {
	try {
		return await readFile(file, "utf8");
	} catch {
		return null;
	}
}

/** A previous build's output: Manabi's data.json and the vault README this build writes. */
async function isDemoVault(dir: string): Promise<boolean> {
	if (!existsSync(path.join(dir, ...PLUGIN_DIR.split("/"), "data.json"))) return false;
	const readme = await readText(path.join(dir, "README.md"));
	return readme?.split("\n", 1)[0] === README_TITLE;
}

/**
 * Throws unless `writeVault` may empty `target`: never the filesystem root,
 * the home folder, the repository root, the source vault, a folder inside it
 * or one of its ancestors; an existing non-empty directory only when it is a
 * demo vault built by this script. Reads only.
 */
export async function assertWritableTarget(target: string, source: string): Promise<void> {
	const dir = await canonical(target);
	const src = await canonical(source);
	const refuse = (why: string): never => {
		throw new Error(`Refusing to write the demo vault to ${dir}: ${why}`);
	};
	if (path.parse(dir).root === dir) refuse("it is the filesystem root");
	if (dir === (await canonical(os.homedir()))) refuse("it is the home folder");
	if (dir === (await canonical(REPO_ROOT))) refuse("it is the repository root");
	if (isWithin(src, dir)) refuse(`it is the source vault ${src} or inside it`);
	if (isWithin(dir, src)) refuse(`it contains the source vault ${src}`);
	const entries = existsSync(dir) ? await readdir(dir) : [];
	if (entries.length > 0 && !(await isDemoVault(dir))) refuse(`it is not empty and not a demo vault (no ${PLUGIN_DIR}/data.json and README.md "${README_TITLE}")`);
}

/** Checks `target` (`assertWritableTarget`), empties it except the hand-copied plugin files, then writes `files`. */
export async function writeVault(target: string, files: ReadonlyMap<string, string>, source: string): Promise<void> {
	await assertWritableTarget(target, source);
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

/**
 * The demo-vault build (scripts/README.md, "build-demo-vault"): reads the
 * Markdown notes of the source vault, lists its images and opens only the
 * allowlisted paths of its `.obsidian/` (config.ts). Copies every note
 * tagged `manabi/demo` outside the support folder (copy.ts), adds the
 * repo-authored support notes, copies the images the notes embed or link and
 * the shipped theme, snippets and plugins, and writes the vault. The pure part
 * (`buildDemoVault`) is deterministic: same input, same files; it throws once
 * with every refused note and every guard problem, before anything is written.
 */

import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { nfc, nk, tagKey } from "../../src/core/text";
import { cleanBody } from "./cleanup";
import { reviewRoot } from "../../src/adapters/SrSettings";
import { DEMO_TAG, NO_PLUGINS, copyNote, demoIndex, type CopyEnv, type DemoKind, type SourceNote } from "./copy";
import { configFiles, readSourceConfig, type Component, type SourceConfig } from "./config";
import type { VendorPlugins } from "./vendor";
import { vaultProblems } from "./guards";
import { ImageIndex, isImageFile } from "./images";
import { plainFile } from "./safefs";
import { Counter } from "./report";
import { NOTICES_FILE, noticesText } from "./notices";
import {
	PLUGIN_DIR,
	PLUGIN_FILES,
	README_TITLE,
	DOCUMENTATION_FOLDER,
	SUPPORT_FOLDER,
	defaultTemplates,
	demoSettings,
	documentationNotes,
	readmeText,
	scaffoldFiles,
	yamlPort,
} from "./vault";
import { HOME_NOTE_NAME } from "../../src/core/init";
import { joinPath } from "../../src/core/plan";
import { PROP, frontmatterList } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";

export interface SourceVault {
	/** Vault-relative `.md` path → text. */
	notes: ReadonlyMap<string, string>;
	/** Vault-relative paths of the image files (not read). */
	images: readonly string[];
	/** The allowlisted `.obsidian/` files. */
	config: SourceConfig;
	/** Pinned plugin releases the source vault lacks (vendor.ts); none when absent. */
	vendor?: VendorPlugins;
}

export interface BuildResult {
	/** Vault-relative path → text, sorted by path. */
	files: Map<string, string>;
	/** Vault-relative paths copied as they are from the same path of the source vault, sorted. */
	copies: string[];
	/** Vault-relative path → bytes written as they are (vendored plugin files), sorted by path. */
	assets: Map<string, Uint8Array>;
	/** Copied notes per Manabi kind. */
	kinds: Record<DemoKind, number>;
	counts: Counter;
	/** Shipped themes and plugins. */
	components: Component[];
	/** Adapted settings, one line each. */
	changes: string[];
	/** Allowlisted components not shipped, with the reason. */
	skipped: string[];
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;
const SKIPPED_DIR = /^\./;
/** The directory holding package.json. */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Path, title, frontmatter and body of a source note; `null` without frontmatter or when it does not parse (not a demo note). */
export function parseNote(notePath: string, raw: string): SourceNote | null {
	const text = nfc(raw.replace(/\r\n/g, "\n"));
	const m = FRONTMATTER.exec(text);
	if (m === null) return null;
	const fm = parseYaml(m[1] ?? "");
	if (typeof fm !== "object" || fm === null || Array.isArray(fm)) return null;
	const title = path.posix.basename(notePath, ".md");
	return { path: nfc(notePath), title: nfc(title), fm: fm as Record<string, unknown>, body: text.slice(m[0].length) };
}

/** The parsed YAML, or null when it does not parse. */
function parseYaml(text: string): unknown {
	try {
		return YAML.parse(text);
	} catch {
		return null;
	}
}

function byPath(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The notes whose property tags include the demo tag, sorted by path. Of the
 * support folder only the documentation folder's notes are taken; a note there
 * named like a repo-authored note gives way to it (both counted).
 */
function selectNotes(notes: ReadonlyMap<string, string>, repoNames: ReadonlySet<string>, counts: Counter): SourceNote[] {
	return [...notes.entries()]
		.sort(([a], [b]) => byPath(a, b))
		.map(([p, text]) => parseNote(p, text))
		.filter((n): n is SourceNote => n !== null && frontmatterList(n.fm[PROP.tags]).some((t) => tagKey(t) === DEMO_TAG))
		.filter((n) => {
			if (!n.path.startsWith(`${SUPPORT_FOLDER}/`)) return true;
			if (!n.path.startsWith(`${DOCUMENTATION_FOLDER}/`)) {
				counts.add("support-note-excluded", 1, n.title);
				return false;
			}
			if (!repoNames.has(nk(n.title))) return true;
			counts.add("repo-note-kept", 1, n.title);
			return false;
		});
}

/** Copies the notes into `files`, counts them per kind; returns every finding of the refused notes. */
function copyNotes(notes: readonly SourceNote[], env: CopyEnv, files: Map<string, string>, kinds: Record<DemoKind, number>): string[] {
	const findings: string[] = [];
	for (const note of notes) {
		const out = copyNote(note, env);
		if ("findings" in out) {
			findings.push(...out.findings);
			continue;
		}
		add(files, out.path, out.text, note.path);
		kinds[out.kind]++;
	}
	return findings;
}

/** Copies the demo notes of `source` with `settings`, adds the vault's own files and the embedded images; throws once on refused notes and guard problems. */
export function buildDemoVault(source: SourceVault, settings: Settings = demoSettings()): BuildResult {
	const counts = new Counter();
	const docs = documentationNotes();
	const notes = selectNotes(source.notes, new Set([...docs.keys()].map((p) => nk(path.posix.basename(p, ".md")))), counts);
	const templates = defaultTemplates();
	const images = new ImageIndex(source.images);
	// Demo notes may link the repo-authored support notes (e.g. [[Romaji input table]]).
	const demo = demoIndex(notes, [...docs.keys()].map((p) => path.posix.basename(p, ".md")), settings);
	const files = scaffoldFiles(settings, templates, yamlPort);
	const kinds: Record<DemoKind, number> = { vocab: 0, kanji: 0, grammar: 0, collection: 0, note: 0, book: 0, chapter: 0, exercise: 0, plain: 0 };
	const findings = copyNotes(notes, { settings, demo, images, yaml: yamlPort, counts }, files, kinds);
	const names = new Set([...files.keys(), ...docs.keys()].filter((p) => p.endsWith(".md")).map((p) => nk(path.posix.basename(p, ".md"))));
	for (const [p, text] of docs) add(files, p, unlinkMissing(text, names, counts));
	const config = configFiles(source.config, {
		notes: [...files.keys()].filter((p) => p.endsWith(".md") && !p.startsWith(`${settings.folders.templates}/`)),
		tags: tagsIn(files),
		flashcardTag: settings.flashcards.tag,
		reviewTag: reviewRoot(settings, NO_PLUGINS).tag,
		home: joinPath(settings.folders.home, HOME_NOTE_NAME).replace(/\.md$/, ""),
		images: source.images,
	}, source.vendor);
	const logo = config.banner;
	for (const [p, text] of config.files) add(files, p, text);
	if (config.components.length > 0 || config.snippets.length > 0) add(files, NOTICES_FILE, noticesText(config.components, config.snippets, logo));
	// A note may embed the vault logo that is also Notebook Navigator's banner.
	const copies = [...new Set([...images.used(), ...config.copies])].sort(byPath);
	add(files, "README.md", readmeText({ components: config.components, images: images.used(), snippets: config.snippets, logo }));
	const assets = new Map([...config.assets.entries()].sort(([a], [b]) => byPath(a, b)));
	for (const p of assets.keys()) if ([...files.keys(), ...copies].some((q) => nk(q) === nk(p))) throw new Error(`${p} is written twice`);
	const selected = new Set(notes.map((n) => n.path));
	const problems = [...findings, ...vaultProblems(files, settings.folders.templates, copies, [...assets.keys()], selected)];
	if (problems.length > 0) throw new Error(`The demo vault has problems:\n${problems.join("\n")}`);
	const sorted = new Map([...files.entries()].sort(([a], [b]) => byPath(a, b)));
	return { files: sorted, copies, assets, kinds, counts, components: config.components, changes: config.changes, skipped: config.skipped };
}

/** Adds a file; a second file at the same path (Unicode- and case-insensitive) is an error. */
function add(files: Map<string, string>, rel: string, text: string, from = rel): void {
	if ([...files.keys()].some((p) => nk(p) === nk(rel))) throw new Error(`${from}: ${rel} is written twice`);
	files.set(rel, text);
}

/** A repo-authored note with its links to notes the vault lacks (a smaller source vault) as text. */
function unlinkMissing(text: string, names: ReadonlySet<string>, counts: Counter): string {
	const m = FRONTMATTER.exec(text);
	const head = m === null ? "" : m[0];
	const body = cleanBody(text.slice(head.length), {
		resolves: (target) => names.has(nk(target.split("/").pop() ?? "")),
		mapTag: () => "keep",
		image: () => null,
		counts,
	});
	return head + body;
}

/** Frontmatter tags of the notes, without `#`. */
function tagsIn(files: ReadonlyMap<string, string>): Set<string> {
	const tags = new Set<string>();
	for (const [p, text] of files) {
		const m = p.endsWith(".md") ? FRONTMATTER.exec(text) : null;
		if (m === null) continue;
		const fm: unknown = YAML.parse(m[1] ?? "");
		if (typeof fm === "object" && fm !== null && !Array.isArray(fm)) for (const t of propertyTags(fm as Record<string, unknown>)) tags.add(t);
	}
	return tags;
}

/** The `tags` property's tags, trimmed and without `#`. */
function propertyTags(fm: Readonly<Record<string, unknown>>): string[] {
	return frontmatterList(fm[PROP.tags])
		.map((t) => t.trim().replace(/^#/, ""))
		.filter((t) => t !== "");
}

/**
 * Reads `source` and the plugin releases (`vendor`), builds the demo vault and
 * writes it to `target`. A refused build throws before `writeVault`, so the
 * previous vault stays as it was (ADR-4).
 */
export async function buildVaultTo(source: string, target: string, vendor: () => Promise<VendorPlugins>): Promise<BuildResult> {
	const result = buildDemoVault({ ...(await readSourceVault(source)), vendor: await vendor() });
	await writeVault(target, result.files, source, result.copies, result.assets);
	return result;
}

/** Every `.md` file (read) and image file (listed) of the vault outside dot folders (so never `.obsidian/`), by NFC vault-relative path. */
export async function readSourceVault(root: string): Promise<SourceVault> {
	const notes = new Map<string, string>();
	const images: string[] = [];
	async function walk(dir: string, rel: string): Promise<void> {
		for (const entry of await readdir(dir, { withFileTypes: true })) {
			const relPath = rel === "" ? entry.name : `${rel}/${entry.name}`;
			if (entry.isDirectory() && !SKIPPED_DIR.test(entry.name)) await walk(path.join(dir, entry.name), relPath);
			else if (entry.isFile() && entry.name.endsWith(".md")) notes.set(nfc(relPath), await readFile(path.join(dir, entry.name), "utf8"));
			else if (entry.isFile() && isImageFile(entry.name)) images.push(relPath);
		}
	}
	await walk(root, "");
	return { notes, images: images.sort(byPath), config: await readSourceConfig(root) };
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

/**
 * Checks `target` (`assertWritableTarget`) and every copy (a plain file below
 * `source`, no symlink: safefs.ts), empties the target except the hand-copied
 * plugin files, then writes `files` and `assets` and copies `copies` from the
 * same path below `source`.
 */
export async function writeVault(
	target: string,
	files: ReadonlyMap<string, string>,
	source: string,
	copies: readonly string[] = [],
	assets: ReadonlyMap<string, Uint8Array> = new Map(),
): Promise<void> {
	await assertWritableTarget(target, source);
	for (const rel of copies) if ((await plainFile(source, rel)) === null) throw new Error(`${rel} is missing in the source vault`);
	await mkdir(target, { recursive: true });
	const keep = new Map<string, Buffer>();
	for (const rel of PLUGIN_FILES) {
		const file = path.join(target, ...rel.split("/"));
		if (existsSync(file)) keep.set(rel, await readFile(file));
	}
	for (const entry of await readdir(target)) await rm(path.join(target, entry), { recursive: true, force: true });
	for (const [rel, content] of [...keep.entries(), ...files.entries(), ...assets.entries()]) {
		const file = path.join(target, ...rel.split("/"));
		await mkdir(path.dirname(file), { recursive: true });
		await writeFile(file, content);
	}
	for (const rel of copies) {
		const from = await plainFile(source, rel);
		if (from === null) throw new Error(`${rel} is missing in the source vault`);
		const file = path.join(target, ...rel.split("/"));
		await mkdir(path.dirname(file), { recursive: true });
		await copyFile(from, file);
	}
}

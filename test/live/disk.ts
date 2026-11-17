/**
 * What a live test reads back from the temp vault on disk (plan T7.3): the
 * entries outside `.obsidian`, content hashes to prove "no file changed",
 * and a note's frontmatter. Node only; runs next to Obsidian, not in it.
 */

import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";

/** Obsidian's own folders: config and trash are never part of a vault check. */
const IGNORED_TOP = new Set([".obsidian", ".trash"]);

export interface VaultEntry {
	/** Vault-relative, `/`-separated, spelled as on disk (NFD stays NFD). */
	path: string;
	type: "file" | "folder";
}

/** Every file and folder of the vault outside `.obsidian` and `.trash`, sorted by path. */
export async function listVault(root: string): Promise<VaultEntry[]> {
	const out: VaultEntry[] = [];
	const walk = async (rel: string): Promise<void> => {
		const entries = await readdir(path.join(root, ...rel.split("/").filter(Boolean)), { withFileTypes: true });
		for (const entry of entries) {
			if (rel === "" && IGNORED_TOP.has(entry.name)) continue;
			const child = rel === "" ? entry.name : `${rel}/${entry.name}`;
			if (entry.isDirectory()) {
				out.push({ path: child, type: "folder" });
				await walk(child);
			} else if (entry.isFile()) out.push({ path: child, type: "file" });
		}
	};
	await walk("");
	return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** Path → content hash for files, `"<folder>"` for folders. */
export type VaultSnapshot = Record<string, string>;

const FOLDER = "<folder>";

export async function snapshotVault(root: string): Promise<VaultSnapshot> {
	const snapshot: VaultSnapshot = {};
	for (const entry of await listVault(root)) {
		snapshot[entry.path] =
			entry.type === "folder" ? FOLDER : createHash("sha256").update(await readFile(path.join(root, ...entry.path.split("/")))).digest("hex");
	}
	return snapshot;
}

export interface SnapshotDiff {
	added: string[];
	removed: string[];
	changed: string[];
}

export function diffSnapshots(before: VaultSnapshot, after: VaultSnapshot): SnapshotDiff {
	const added = Object.keys(after).filter((p) => !(p in before));
	const removed = Object.keys(before).filter((p) => !(p in after));
	const changed = Object.keys(after).filter((p) => p in before && before[p] !== after[p]);
	return { added: added.sort(), removed: removed.sort(), changed: changed.sort() };
}

export function isEmptyDiff(diff: SnapshotDiff): boolean {
	return diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0;
}

export interface ParsedNote {
	/** `{}` without frontmatter. */
	frontmatter: Record<string, unknown>;
	body: string;
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** Splits a note into its YAML frontmatter (parsed) and the body after it. */
export function parseNote(text: string): ParsedNote {
	const match = FRONTMATTER.exec(text);
	if (match === null) return { frontmatter: {}, body: text };
	const data: unknown = parse(match[1] ?? "");
	const frontmatter = typeof data === "object" && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
	return { frontmatter, body: text.slice(match[0].length) };
}

/** The `tags` property as a string list (a single string counts as one tag). */
export function tagsOf(note: ParsedNote): string[] {
	const tags = note.frontmatter["tags"];
	if (typeof tags === "string") return [tags];
	return Array.isArray(tags) ? tags.filter((t): t is string => typeof t === "string") : [];
}

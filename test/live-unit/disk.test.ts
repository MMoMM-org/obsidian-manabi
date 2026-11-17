/**
 * Disk read-back of the live tests (plan T7.3): vault listing without
 * `.obsidian`, snapshot diff for "no file changed", frontmatter parsing.
 */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { diffSnapshots, isEmptyDiff, listVault, parseNote, snapshotVault, tagsOf } from "../live/disk";

let root: string;

beforeEach(async () => {
	root = await mkdtemp(path.join(tmpdir(), "manabi-live-disk-"));
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

async function put(rel: string, content: string): Promise<void> {
	const file = path.join(root, ...rel.split("/"));
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, content);
}

describe("listVault", () => {
	it("lists files and folders outside .obsidian and .trash, sorted", async () => {
		await put(".obsidian/app.json", "{}");
		await put(".trash/old.md", "x");
		await put("Vocab/食べる.md", "a");
		await put("Home.md", "b");
		await mkdir(path.join(root, "Empty"));

		expect(await listVault(root)).toEqual([
			{ path: "Empty", type: "folder" },
			{ path: "Home.md", type: "file" },
			{ path: "Vocab", type: "folder" },
			{ path: "Vocab/食べる.md", type: "file" },
		]);
	});

	it("is empty for a vault with only its config", async () => {
		await put(".obsidian/community-plugins.json", "[]");
		expect(await listVault(root)).toEqual([]);
	});

	it("keeps the on-disk spelling of a decomposed (NFD) name", async () => {
		const nfd = "語彙 - ごい".normalize("NFD");
		await put(`${nfd}/x.md`, "x");
		const [folder] = await listVault(root);
		// Linux keeps the bytes; APFS keeps the spelling it was given.
		expect(folder?.path.normalize("NFC")).toBe("語彙 - ごい");
	});
});

describe("snapshotVault / diffSnapshots", () => {
	it("reports added, removed and changed files and folders", async () => {
		await put("keep.md", "same");
		await put("edit.md", "one");
		await put("gone.md", "bye");
		const before = await snapshotVault(root);

		await put("edit.md", "two");
		await rm(path.join(root, "gone.md"));
		await put("New/added.md", "hi");
		const diff = diffSnapshots(before, await snapshotVault(root));

		expect(diff).toEqual({ added: ["New", "New/added.md"], removed: ["gone.md"], changed: ["edit.md"] });
		expect(isEmptyDiff(diff)).toBe(false);
	});

	it("is empty when nothing changed", async () => {
		await put("a.md", "x");
		const snap = await snapshotVault(root);
		expect(isEmptyDiff(diffSnapshots(snap, await snapshotVault(root)))).toBe(true);
	});
});

describe("parseNote / tagsOf", () => {
	it("splits the frontmatter from the body", () => {
		const note = parseNote("---\ntags:\n  - manabi/vocab/verb\n  - linker-include\nreading: たべる\n---\n# 食べる\n");
		expect(note.frontmatter).toEqual({ tags: ["manabi/vocab/verb", "linker-include"], reading: "たべる" });
		expect(note.body).toBe("# 食べる\n");
		expect(tagsOf(note)).toEqual(["manabi/vocab/verb", "linker-include"]);
	});

	it("treats a note without frontmatter as all body", () => {
		expect(parseNote("# Plain\n")).toEqual({ frontmatter: {}, body: "# Plain\n" });
		expect(tagsOf(parseNote("# Plain\n"))).toEqual([]);
	});

	it("reads a single string tag and ignores non-string entries", () => {
		expect(tagsOf(parseNote("---\ntags: manabi/kanji\n---\n"))).toEqual(["manabi/kanji"]);
		expect(tagsOf(parseNote("---\ntags: [a, 3, b]\n---\n"))).toEqual(["a", "b"]);
	});
});

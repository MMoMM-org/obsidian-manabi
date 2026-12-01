/**
 * Self-test of the seeded vault generator (SDD Implementation Gotchas: never
 * commit NFD file names — generate them in tests).
 */

import { readdirSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";
import { defaultData } from "../../src/core/settings";
import { classifier } from "../../src/kinds/registry";
import { generateVaultFiles, makeVault } from "./makeVault";

const REPO_ROOT = path.resolve(__dirname, "../..");
const SKIP_DIRS = new Set(["node_modules", ".git", "coverage", "reports", ".stryker-tmp", "claude-docker-home"]);

function* walk(dir: string): Generator<string> {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (SKIP_DIRS.has(entry.name)) continue;
		const full = path.join(dir, entry.name);
		yield full;
		if (entry.isDirectory()) yield* walk(full);
	}
}

function frontmatterOf(content: string): Record<string, unknown> {
	const match = /^---\n([\s\S]*?)\n---\n/.exec(content);
	if (!match?.[1]) throw new Error("no frontmatter");
	return parse(match[1]) as Record<string, unknown>;
}

/** A 20k-note vault under coverage on a shared CI runner can take longer than the 5 s default (correctness, not a perf budget). */
const LARGE_VAULT_TIMEOUT_MS = 30_000;

describe("generateVaultFiles", () => {
	it("is deterministic for a seed and differs across seeds", () => {
		const a = generateVaultFiles({ seed: 7, notes: 20 });

		expect(generateVaultFiles({ seed: 7, notes: 20 })).toEqual(a);
		expect(generateVaultFiles({ seed: 8, notes: 20 })).not.toEqual(a);
	});

	it("generates the requested number of unique notes with parseable kind-tagged frontmatter", () => {
		const files = generateVaultFiles({ seed: 1, notes: 300 });

		expect(files).toHaveLength(300);
		expect(new Set(files.map((f) => f.path)).size).toBe(300);
		for (const file of files) {
			expect(file.path.endsWith(".md")).toBe(true);
			const tags = frontmatterOf(file.content)["tags"] as string[];
			expect(tags.some((t) => /^manabi\/(vocab\/(verb|noun|adjective|adverb|other)|kanji|grammar)$/.test(t))).toBe(true);
		}
	});

	it("tags every note of a 20k vault so it classifies to its kind under the default settings", () => {
		const classify = classifier(defaultData().settings);
		const files = generateVaultFiles({ seed: 7, notes: 20_000 });

		const kinds = files.map((f) => classify({ path: f.path, tags: frontmatterOf(f.content)["tags"] as string[] }));

		expect(kinds.filter((k) => k === null)).toHaveLength(0);
		expect(new Set(kinds)).toEqual(new Set(["vocab", "kanji", "grammar"]));
	}, LARGE_VAULT_TIMEOUT_MS);

	it("uses NFC paths by default", () => {
		const files = generateVaultFiles({ seed: 1, notes: 50 });

		expect(files.every((f) => f.path === f.path.normalize("NFC"))).toBe(true);
	});

	it("nfd: true decomposes paths, so they differ from but normalise to the NFC paths", () => {
		const nfc = generateVaultFiles({ seed: 3, notes: 50 });
		const nfd = generateVaultFiles({ seed: 3, notes: 50, nfd: true });

		expect(nfd.map((f) => f.path.normalize("NFC"))).toEqual(nfc.map((f) => f.path));
		expect(nfd.filter((f, i) => f.path !== nfc[i]?.path).length).toBeGreaterThan(0);
		expect(nfd.every((f) => f.path === f.path.normalize("NFD"))).toBe(true);
	});
});

describe("makeVault", () => {
	it("seeds a FakeVault with the generated files", () => {
		const vault = makeVault({ seed: 5, notes: 25 });

		expect(vault.getMarkdownFiles()).toHaveLength(25);
		expect(vault.writeLog).toEqual([]);
	});
});

describe("repository hygiene", () => {
	it("contains no NFD file or folder names", () => {
		const offenders = [...walk(REPO_ROOT)]
			.map((full) => path.relative(REPO_ROOT, full))
			.filter((rel) => rel !== rel.normalize("NFC"));

		expect(offenders).toEqual([]);
	});
});

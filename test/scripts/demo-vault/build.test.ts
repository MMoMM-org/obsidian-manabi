/**
 * The demo-vault build end to end (scripts/demo-vault/build.ts): a golden test
 * on synthetic old-format notes (test/fixtures/demo/vault → expected), the
 * write step, and the guards on the committed `manabi-demo/`.
 */

import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import YAML from "yaml";
import { classify } from "../../../src/kinds/registry";
import { buildDemoVault, readSourceVault, writeVault } from "../../../scripts/demo-vault/build";
import { vaultProblems } from "../../../scripts/demo-vault/guards";
import { demoSettings } from "../../../scripts/demo-vault/vault";

const FIXTURES = path.resolve(__dirname, "../../fixtures/demo");
const DEMO_VAULT = path.resolve(__dirname, "../../../manabi-demo");
const PLUGIN_FILES = new Set(["main.js", "manifest.json", "styles.css"].map((f) => `.obsidian/plugins/manabi/${f}`));
const temps: string[] = [];

/** Every file below `root` (dot folders included) by vault-relative path. */
async function readTree(root: string, rel = ""): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	for (const entry of await readdir(path.join(root, rel), { withFileTypes: true })) {
		const child = rel === "" ? entry.name : `${rel}/${entry.name}`;
		if (entry.isDirectory()) for (const [k, v] of await readTree(root, child)) out.set(k, v);
		else out.set(child, await readFile(path.join(root, child), "utf8"));
	}
	return out;
}

function sorted(files: ReadonlyMap<string, string>): Array<[string, string]> {
	return [...files.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

async function tempDir(): Promise<string> {
	const dir = await mkdtemp(path.join(os.tmpdir(), "manabi-demo-"));
	temps.push(dir);
	return dir;
}

afterEach(async () => {
	for (const dir of temps.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("readSourceVault", () => {
	it("reads Markdown notes only and never the .obsidian folder", async () => {
		const files = await readSourceVault(path.join(FIXTURES, "vault"));
		expect([...files.keys()].some((p) => p.startsWith(".obsidian/") || !p.endsWith(".md"))).toBe(false);
		expect(files.size).toBe(9);
	});
});

describe("buildDemoVault", () => {
	it("builds the expected vault from the synthetic old-format notes", async () => {
		const result = buildDemoVault(await readSourceVault(path.join(FIXTURES, "vault")));
		expect(sorted(result.files)).toEqual(sorted(await readTree(path.join(FIXTURES, "expected"))));
		expect(result.kinds).toEqual({ vocab: 2, grammar: 1, collection: 1, note: 1, book: 1, chapter: 1, plain: 1 });
	});

	it("is deterministic: the same notes in another order give the same files", async () => {
		const sources = await readSourceVault(path.join(FIXTURES, "vault"));
		const reversed = new Map([...sources.entries()].reverse());
		expect(sorted(buildDemoVault(reversed).files)).toEqual(sorted(buildDemoVault(sources).files));
	});

	it("refuses a vault with a guard problem", () => {
		const note = "---\nCreated: 2025-01-01\ntags:\n  - kinko/demo\n  - nihongo/grammar\n---\nSee `=this.x` and banner: x\n";
		const sources = new Map([["日本語の柱 - にほんごのはしら (Pillars of Japanese)/文法 - ぶんぽう (Grammar)/G.md", note]]);
		expect(() => buildDemoVault(sources)).toThrow(/banner:/);
	});
});

describe("writeVault", () => {
	it("replaces the old contents but keeps the plugin files copied in by hand", async () => {
		const target = await tempDir();
		await mkdir(path.join(target, ".obsidian/plugins/manabi"), { recursive: true });
		await writeFile(path.join(target, ".obsidian/plugins/manabi/main.js"), "plugin");
		await writeFile(path.join(target, "stale.md"), "old");
		await writeVault(target, new Map([["A/B.md", "new\n"]]));
		expect(Object.fromEntries(await readTree(target))).toEqual({ ".obsidian/plugins/manabi/main.js": "plugin", "A/B.md": "new\n" });
	});
});

describe("manabi-demo", () => {
	it.runIf(existsSync(DEMO_VAULT))("passes the guards: text files only, no banners, demo or old tags, links resolve, frontmatter parses", async () => {
		const files = await readTree(DEMO_VAULT);
		for (const p of PLUGIN_FILES) files.delete(p);
		expect(vaultProblems(files, demoSettings().folders.templates)).toEqual([]);
	});

	it.runIf(existsSync(DEMO_VAULT))("has a Manabi kind for every note outside the support and home notes", async () => {
		const settings = demoSettings();
		const files = await readTree(DEMO_VAULT);
		const unclassified = [...files.entries()]
			.filter(([p]) => p.endsWith(".md") && p.includes("/") && !p.startsWith("サポート - (Support)/"))
			.filter(([p, text]) => {
				const fm = YAML.parse(text.split("---\n")[1] ?? "") as { tags?: string[] };
				return classify({ path: p, tags: fm.tags ?? [] }, settings) === null;
			})
			.map(([p]) => p);
		expect(unclassified).toEqual([]);
	});
});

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
import { assertWritableTarget, buildDemoVault, readSourceVault, writeVault } from "../../../scripts/demo-vault/build";
import { vaultProblems } from "../../../scripts/demo-vault/guards";
import { README_TITLE, demoSettings } from "../../../scripts/demo-vault/vault";

const FIXTURES = path.resolve(__dirname, "../../fixtures/demo");
const REPO = path.resolve(__dirname, "../../..");
const DEMO_VAULT = path.join(REPO, "manabi-demo");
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

/** A demo vault as a previous build left it, with the plugin files copied in by hand. */
async function builtVault(target: string): Promise<void> {
	await mkdir(path.join(target, ".obsidian/plugins/manabi"), { recursive: true });
	await writeFile(path.join(target, ".obsidian/plugins/manabi/data.json"), "{}\n");
	for (const f of ["main.js", "manifest.json", "styles.css"]) await writeFile(path.join(target, ".obsidian/plugins/manabi", f), `plugin ${f}`);
	await writeFile(path.join(target, "README.md"), `${README_TITLE}\n\nold\n`);
	await writeFile(path.join(target, "stale.md"), "old");
}

describe("writeVault", () => {
	const NEW = new Map([["A/B.md", "new\n"]]);

	it("replaces the old contents of a built demo vault but keeps the plugin files copied in by hand", async () => {
		const source = await tempDir();
		const target = await tempDir();
		await builtVault(target);
		await writeVault(target, NEW, source);
		expect(Object.fromEntries(await readTree(target))).toEqual({
			".obsidian/plugins/manabi/main.js": "plugin main.js",
			".obsidian/plugins/manabi/manifest.json": "plugin manifest.json",
			".obsidian/plugins/manabi/styles.css": "plugin styles.css",
			"A/B.md": "new\n",
		});
	});

	it("writes into an empty or a missing directory", async () => {
		const source = await tempDir();
		const empty = await tempDir();
		await writeVault(empty, NEW, source);
		expect(Object.fromEntries(await readTree(empty))).toEqual({ "A/B.md": "new\n" });
		const missing = path.join(await tempDir(), "new-vault");
		await writeVault(missing, NEW, source);
		expect(Object.fromEntries(await readTree(missing))).toEqual({ "A/B.md": "new\n" });
	});

	it("refuses a non-empty directory that is not a demo vault and leaves it alone", async () => {
		const source = await tempDir();
		const target = await tempDir();
		await writeFile(path.join(target, "keep.md"), "mine");
		await expect(writeVault(target, NEW, source)).rejects.toThrow(/not a demo vault/);
		expect(Object.fromEntries(await readTree(target))).toEqual({ "keep.md": "mine" });
	});

	it("refuses a directory with only one of the two markers", async () => {
		const source = await tempDir();
		const readmeOnly = await tempDir();
		await writeFile(path.join(readmeOnly, "README.md"), `${README_TITLE}\n`);
		await expect(writeVault(readmeOnly, NEW, source)).rejects.toThrow(/not a demo vault/);
		const dataOnly = await tempDir();
		await mkdir(path.join(dataOnly, ".obsidian/plugins/manabi"), { recursive: true });
		await writeFile(path.join(dataOnly, ".obsidian/plugins/manabi/data.json"), "{}\n");
		await expect(writeVault(dataOnly, NEW, source)).rejects.toThrow(/not a demo vault/);
	});

	it("refuses the source, a folder inside it and its parent, and leaves them alone", async () => {
		const parent = await tempDir();
		const source = path.join(parent, "vault");
		await mkdir(path.join(source, "inner"), { recursive: true });
		await writeFile(path.join(source, "inner/note.md"), "note");
		await expect(writeVault(source, NEW, source)).rejects.toThrow(/source vault/);
		await expect(writeVault(path.join(source, "x", ".."), NEW, source)).rejects.toThrow(/source vault/);
		await expect(writeVault(path.join(source, "inner"), NEW, source)).rejects.toThrow(/source vault/);
		await expect(writeVault(path.join(source, "inner/new"), NEW, source)).rejects.toThrow(/source vault/);
		await expect(writeVault(parent, NEW, source)).rejects.toThrow(/source vault/);
		expect(Object.fromEntries(await readTree(parent))).toEqual({ "vault/inner/note.md": "note" });
	});
});

describe("assertWritableTarget", () => {
	it("refuses the filesystem root, the home folder and the repository root", async () => {
		const source = await tempDir();
		await expect(assertWritableTarget(path.parse(process.cwd()).root, source)).rejects.toThrow(/filesystem root/);
		await expect(assertWritableTarget(os.homedir(), source)).rejects.toThrow(/home folder/);
		await expect(assertWritableTarget(REPO, source)).rejects.toThrow(/repository root/);
		await expect(assertWritableTarget(path.join(REPO, "scripts", ".."), source)).rejects.toThrow(/repository root/);
	});

	it.runIf(existsSync(DEMO_VAULT))("accepts the committed demo vault", async () => {
		await expect(assertWritableTarget(DEMO_VAULT, await tempDir())).resolves.toBeUndefined();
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

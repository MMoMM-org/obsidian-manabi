/**
 * The demo-vault build end to end (scripts/demo-vault/build.ts): a golden test
 * on synthetic Manabi-format notes (test/fixtures/demo/vault → expected), the
 * write step, and the guards on the committed `manabi-demo/`.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import YAML from "yaml";
import { classify } from "../../../src/kinds/registry";
import { assertWritableTarget, buildDemoVault, buildVaultTo, readSourceVault, writeVault } from "../../../scripts/demo-vault/build";
import { isRepoNote, vaultProblems } from "../../../scripts/demo-vault/guards";
import { README_TITLE, demoSettings } from "../../../scripts/demo-vault/vault";
import { navigatorBanners } from "../../../scripts/demo-vault/navigator";
import { RELEASES, readVendor } from "../../../scripts/demo-vault/vendor";

const FIXTURES = path.resolve(__dirname, "../../fixtures/demo");
const REPO = path.resolve(__dirname, "../../..");
const DEMO_VAULT = path.join(REPO, "manabi-demo");
const PLUGIN_FILES = new Set(["main.js", "manifest.json", "styles.css"].map((f) => `.obsidian/plugins/manabi/${f}`));
const temps: string[] = [];
/** The vault logo the fixture's Notebook Navigator settings name as their banner, as the study vault does. */
const LOGO_IMAGE = "学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/画像 - がぞう (Images)/Vault Logo.jpg";

/** Every file below `root` (dot folders included) by vault-relative path. */
async function readTree(root: string, rel = ""): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	for (const [k, v] of await readBytes(root, rel)) out.set(k, v.toString("utf8"));
	return out;
}

async function readBytes(root: string, rel = ""): Promise<Map<string, Buffer>> {
	const out = new Map<string, Buffer>();
	for (const entry of await readdir(path.join(root, rel), { withFileTypes: true })) {
		const child = rel === "" ? entry.name : `${rel}/${entry.name}`;
		if (entry.isDirectory()) for (const [k, v] of await readBytes(root, child)) out.set(k, v);
		else out.set(child, await readFile(path.join(root, child)));
	}
	return out;
}

/** A build's files, assets and copies (read from `source`) as bytes, like `readBytes` of the written vault. */
async function builtBytes(
	result: { files: ReadonlyMap<string, string>; assets: ReadonlyMap<string, Uint8Array>; copies: readonly string[] },
	source: string,
): Promise<Map<string, Buffer>> {
	const out = new Map<string, Buffer>();
	for (const [k, v] of result.files) out.set(k, Buffer.from(v, "utf8"));
	for (const [k, v] of result.assets) out.set(k, Buffer.from(v));
	for (const rel of result.copies) out.set(rel, await readFile(path.join(source, rel)));
	return out;
}

function sorted<T>(files: ReadonlyMap<string, T>): Array<[string, T]> {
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
	it("reads the Markdown notes, lists the images and never takes a note from the .obsidian folder", async () => {
		const source = await readSourceVault(path.join(FIXTURES, "vault"));
		expect([...source.notes.keys()].some((p) => p.startsWith(".obsidian/") || !p.endsWith(".md"))).toBe(false);
		expect(source.notes.size).toBe(12);
		expect(source.images).toEqual([
			"Media/Banners/Cover A1.jpg",
			"Media/Images/RomajiEquivalents.jpg",
			"Media/Images/flag.png",
			"Media/Images/unused.png",
			"Media/map.svg",
			LOGO_IMAGE,
		]);
	});

	it("opens only the allowlisted .obsidian paths: never another plugin's settings or snippet", async () => {
		const { config } = await readSourceVault(path.join(FIXTURES, "vault"));
		expect([...config.present].sort()).toEqual([
			"appearance.json",
			"plugins/homepage/data.json",
			"plugins/homepage/main.js",
			"plugins/homepage/manifest.json",
			"plugins/notebook-navigator/data.json",
			"plugins/obsidian-spaced-repetition/data.json",
			"plugins/obsidian-spaced-repetition/manifest.json",
			"snippets/Vault_Japanese_Icon.css",
			"themes/Minimal/manifest.json",
			"themes/Minimal/theme.css",
		]);
		expect([...config.texts.values()].some((t) => t.includes("SYNTHETIC-NOT-A-KEY"))).toBe(false);
	});
});

describe("readSourceVault with symlinks", () => {
	it("skips a symlinked image, a symlinked folder and a symlinked note", async () => {
		const vault = await tempDir();
		const outside = await tempDir();
		await mkdir(path.join(outside, "Private"), { recursive: true });
		await writeFile(path.join(outside, "Private/secret.png"), "x");
		await writeFile(path.join(outside, "secret.md"), "---\ntags: [manabi/demo]\n---\n");
		await mkdir(path.join(vault, "Media"), { recursive: true });
		await writeFile(path.join(vault, "Media/flag.png"), "x");
		await symlink(path.join(outside, "Private/secret.png"), path.join(vault, "Media/linked.png"));
		await symlink(path.join(outside, "Private"), path.join(vault, "Linked"));
		await symlink(path.join(outside, "secret.md"), path.join(vault, "secret.md"));
		const source = await readSourceVault(vault);
		expect(source.images).toEqual(["Media/flag.png"]);
		expect(source.notes.size).toBe(0);
	});
});

const PILLARS = "日本語の柱 - にほんごのはしら (Pillars of Japanese)";
const BOOK_DIR = "学習資料 - がくしゅうしりょう (Learning Materials)/本 - ほん (Books)/Sample/A1";
const SELECTED = [
	`${PILLARS}/語彙 - ごい (Vocabulary)/たべる.md`,
	`${PILLARS}/語彙 - ごい (Vocabulary)/みず.md`,
	`${PILLARS}/文法 - ぶんぽう (Grammar)/Particle - を.md`,
	`${PILLARS}/語彙集 - ごいしゅう (Collections)/Drinks.md`,
	`${BOOK_DIR}/Sample Course A1.md`,
	`${BOOK_DIR}/ScSA1C01 - Start.md`,
	"個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)/Study Plan.md",
];

/**
 * The fixture's report (DB-3.7): cover banner, review data, stale tag, PDFs, images, embeds, links to text
 * (4 in the notes, 5 in the repo documentation notes, whose examples this vault lacks), the excluded support note, the
 * documentation note that gives way to the repo's; and the copied images.
 */
const REPORT = [
	"embed-removed 1",
	"image 3",
	"image-copied 2",
	"link-to-text 9",
	"pdf-link 3",
	"property-removed: banner 1",
	"property-removed: banner-display 1",
	"property-removed: banner-height 1",
	"repo-note-kept: How to use Manabi 1",
	"review-data-removed 1",
	"review-data-removed: sr-due 1",
	"review-data-removed: sr-ease 1",
	"review-data-removed: sr-interval 1",
	"stale-tag-removed: manabi/collection/elsewhere 1",
	"support-note-excluded: Help 1",
];

async function fixtureBuild(): Promise<ReturnType<typeof buildDemoVault>> {
	return buildDemoVault(await readSourceVault(path.join(FIXTURES, "vault")));
}

/** A Manabi-format vocab note tagged for the demo, with extra properties and tags. */
function demoVocab(extra: string, tags: readonly string[] = []): string {
	return `---\ntags:\n  - manabi/vocab/noun\n${tags.map((t) => `  - ${t}\n`).join("")}  - manabi/demo\nreading: x\n${extra}---\n\nText.\n`;
}

/** A source vault in a temp folder with `notes` (vault-relative path → text). */
async function sourceVault(notes: ReadonlyMap<string, string>): Promise<string> {
	const source = await tempDir();
	for (const [rel, text] of notes) {
		await mkdir(path.dirname(path.join(source, rel)), { recursive: true });
		await writeFile(path.join(source, rel), text);
	}
	return source;
}

/** The message `buildVaultTo` throws for a source vault with `notes`, or null when it builds. */
async function refusal(notes: ReadonlyMap<string, string>): Promise<string | null> {
	return buildVaultTo(await sourceVault(notes), await tempDir(), async () => new Map()).then(
		() => null,
		(e: unknown) => (e instanceof Error ? e.message : String(e)),
	);
}

describe("buildDemoVault", () => {
	it("DB-3.2 / DB-3.3 / DB-3.4 builds the expected vault, byte for byte, from the Manabi-format notes", async () => {
		const source = path.join(FIXTURES, "vault");
		const vendor = await readVendor(path.join(FIXTURES, "vendor"), RELEASES, false);
		const result = buildDemoVault({ ...(await readSourceVault(source)), vendor });
		expect(result.copies).toContain(LOGO_IMAGE);
		expect(JSON.parse(result.files.get(".obsidian/community-plugins.json") ?? "")).toEqual(["manabi", "homepage", "notebook-navigator"]);
		expect(sorted(await builtBytes(result, source))).toEqual(sorted(await readBytes(path.join(FIXTURES, "expected"))));
	});

	it("the expected vault's Notebook Navigator shows the logo the source vault's Notebook Navigator settings name", async () => {
		const expected = path.join(FIXTURES, "expected");
		const data: unknown = JSON.parse(await readFile(path.join(expected, ".obsidian/plugins/notebook-navigator/data.json"), "utf8"));
		expect(navigatorBanners(data)).toEqual([LOGO_IMAGE]);
		expect(await readFile(path.join(expected, LOGO_IMAGE))).toEqual(await readFile(path.join(FIXTURES, "vault", LOGO_IMAGE)));
		expect(existsSync(path.join(expected, ".obsidian/snippets/Vault_Japanese_Logo.css"))).toBe(false);
		const readme = await readFile(path.join(expected, "README.md"), "utf8");
		expect(readme).toContain(`shows the vault logo (\`${LOGO_IMAGE}\`) as its banner`);
		expect(await readFile(path.join(expected, "THIRD-PARTY-NOTICES.md"), "utf8")).toContain(`the vault logo \`${LOGO_IMAGE}\``);
	});

	it("refuses a Notebook Navigator banner from a banner or cover folder (the guards)", async () => {
		const source = await readSourceVault(path.join(FIXTURES, "vault"));
		const vendor = await readVendor(path.join(FIXTURES, "vendor"), RELEASES, false);
		const cover = "Media/Banners/Cover A1.jpg";
		const texts = new Map(source.config.texts);
		texts.set("plugins/notebook-navigator/data.json", JSON.stringify({ vaultProfiles: [{ id: "default", navigationBanner: cover }] }));
		const build = (): unknown => buildDemoVault({ ...source, config: { ...source.config, texts }, vendor });
		expect(build).toThrow(`${cover}: an image from a banner or cover folder`);
	});

	it("copies the Notebook Navigator banner once when a demo note also embeds it", async () => {
		const source = await readSourceVault(path.join(FIXTURES, "vault"));
		const vendor = await readVendor(path.join(FIXTURES, "vendor"), RELEASES, false);
		const note = "---\ntags:\n  - manabi/vocab/noun\n  - manabi/demo\nreading: x\n---\n\n![[Vault Logo.jpg]]\n";
		const notes = new Map([...source.notes, ["Logo note.md", note]]);
		const result = buildDemoVault({ ...source, notes, vendor });
		expect(result.files.get("Logo note.md")).toContain("![[Vault Logo.jpg]]");
		expect(result.copies.filter((p) => p === LOGO_IMAGE)).toEqual([LOGO_IMAGE]);
	});

	it("DB-6.1 ships no Iconic and no Supercharged Links, though the source vault has them complete", async () => {
		const source = path.join(FIXTURES, "vault");
		const vendor = await readVendor(path.join(FIXTURES, "vendor"), RELEASES, false);
		const result = buildDemoVault({ ...(await readSourceVault(source)), vendor });
		const shipped = [...result.files.keys(), ...result.copies, ...result.assets.keys()];
		expect(shipped.filter((p) => /iconic|supercharged/i.test(p))).toEqual([]);
		const enabled = JSON.parse(result.files.get(".obsidian/community-plugins.json") ?? "") as string[];
		expect(enabled).not.toContain("iconic");
		expect(enabled).not.toContain("supercharged-links-obsidian");
		expect(JSON.parse(result.files.get(".obsidian/appearance.json") ?? "").enabledCssSnippets).not.toContain("supercharged-links-gen");
		for (const file of ["THIRD-PARTY-NOTICES.md", "README.md"]) expect(result.files.get(file) ?? "", file).not.toMatch(/iconic|supercharged/i);
	});

	it("DB-1.1 writes every note tagged manabi/demo at its path", async () => {
		const result = await fixtureBuild();
		for (const p of SELECTED) expect(result.files.has(p), p).toBe(true);
	});

	it("DB-1.2 writes no untagged or kinko/demo note; links to them become text, embeds of them go", async () => {
		const result = await fixtureBuild();
		expect(result.files.has("Not in the demo.md")).toBe(false);
		expect(result.files.has("Old Demo Note.md")).toBe(false);
		const vocab = result.files.get(`${PILLARS}/語彙 - ごい (Vocabulary)/たべる.md`) ?? "";
		expect(vocab).toContain("Compare Not in the demo, Old Demo Note and the other verb.");
		expect(vocab).not.toContain("![[Not in the demo]]");
	});

	it("DB-1.3 copies the source's tagged documentation notes, leaves out the rest of the support folder, and adds the repo-authored ones", async () => {
		const result = await fixtureBuild();
		const DOCS = "サポート - (Support)/ドキュメント - (Documentation)/";
		const docs = [...result.files.keys()].filter((p) => p.startsWith(DOCS));
		expect(docs).toEqual([`${DOCS}How to use Manabi.md`, `${DOCS}How-To AI Prompt.md`, `${DOCS}Romaji input table.md`, `${DOCS}Vault Notes.md`]);
		expect(result.files.get(`${DOCS}Vault Notes.md`)).toContain("[[How to use Manabi]]");
		expect(result.files.has("サポート - (Support)/設定 - せってい (Configuration)/Help.md")).toBe(false);
		expect(result.counts.get("support-note-excluded")).toBe(1);
		const plan = result.files.get(SELECTED[6] ?? "") ?? "";
		expect(plan).toContain("[[Romaji input table]]");
	});

	it("DB-1.3 keeps the repo-authored note when a tagged documentation note of the source has its name", async () => {
		const result = await fixtureBuild();
		const howTo = result.files.get("サポート - (Support)/ドキュメント - (Documentation)/How to use Manabi.md") ?? "";
		expect(howTo).not.toContain("older copy");
		expect(result.counts.get("repo-note-kept")).toBe(1);
	});

	it("DB-3.3 / DB-3.4 removes PDF links, copies only the images a note uses, never a cover or a denied image", async () => {
		const result = await fixtureBuild();
		expect(result.copies).toEqual([
			".obsidian/plugins/homepage/main.js",
			".obsidian/plugins/homepage/manifest.json",
			".obsidian/snippets/Vault_Japanese_Icon.css",
			".obsidian/themes/Minimal/manifest.json",
			".obsidian/themes/Minimal/theme.css",
			"Media/Images/flag.png",
			"Media/map.svg",
		]);
		const notes = [...result.files.entries()].filter(([p]) => p.endsWith(".md")).map(([, t]) => t).join("\n");
		expect(notes).not.toMatch(/\.pdf\]\]|Cover A1|RomajiEquivalents|stroke order/);
		expect(result.skipped).toContain("plugin obsidian-spaced-repetition: main.js missing in the source vault");
		expect(JSON.parse(result.files.get(".obsidian/community-plugins.json") ?? "")).toEqual(["manabi", "homepage"]);
		expect(result.files.has(".obsidian/plugins/obsidian-spaced-repetition/data.json")).toBe(false);
		expect(result.files.has("THIRD-PARTY-NOTICES.md")).toBe(true);
	});

	it("DB-2.2 counts the written notes per Manabi kind", async () => {
		const result = await fixtureBuild();
		expect(result.kinds).toEqual({ vocab: 2, kanji: 0, grammar: 1, collection: 1, note: 1, book: 1, chapter: 1, exercise: 0, plain: 1 });
	});

	it("DB-3.7 counts each kind of removal", async () => {
		const { counts } = await fixtureBuild();
		expect(counts.lines()).toEqual(REPORT);
	});

	it("DB-4.1 / DB-4.2 / ADR-4 throws one error naming every refused note and every guard problem, and keeps the previous vault", async () => {
		const notes = new Map([
			[`${PILLARS}/語彙 - ごい (Vocabulary)/A.md`, demoVocab("mood: tired\n")],
			[`${PILLARS}/語彙 - ごい (Vocabulary)/B.md`, demoVocab("", ["private/diary"])],
			[`${PILLARS}/語彙 - ごい (Vocabulary)/C.md`, demoVocab("").replace("Text.", "banner: x")],
		]);
		const source = await sourceVault(notes);
		const target = await tempDir();
		await builtVault(target);
		const previous = await readTree(target);
		const error = await buildVaultTo(source, target, async () => new Map()).then(
			() => null,
			(e: unknown) => (e instanceof Error ? e.message : String(e)),
		);
		expect(error).toContain("A.md: property mood");
		expect(error).toContain("B.md: tag private/diary");
		expect(error).toContain("C.md: contains “banner:”");
		expect(await readTree(target)).toEqual(previous);
	});

	it("DB-5.1 a file:// link or an e-mail address in a selected note stops the build, naming the note", async () => {
		const notes = new Map([
			[`${PILLARS}/語彙 - ごい (Vocabulary)/A.md`, demoVocab("").replace("Text.", "[x](file:///Users/x/a.pdf)")],
			[`${PILLARS}/語彙 - ごい (Vocabulary)/B.md`, demoVocab("").replace("Text.", "Mail taro@example.co.jp")],
		]);
		const error = await refusal(notes);
		expect(error).toContain('A.md: absolute path "file:///Users/x/a.pdf"');
		expect(error).toContain("B.md: email address");
	});

	it("DB-1.1 skips a note whose frontmatter does not parse as YAML and still builds", async () => {
		const good = `${PILLARS}/語彙 - ごい (Vocabulary)/A.md`;
		const bad = `${PILLARS}/語彙 - ごい (Vocabulary)/Bad.md`;
		const source = await sourceVault(new Map([
			[good, demoVocab("")],
			[bad, "---\ntags: [manabi/demo\nreading: x\n---\n\nText.\n"],
		]));
		const result = await buildVaultTo(source, await tempDir(), async () => new Map());
		expect(result.files.has(good)).toBe(true);
		expect(result.files.has(bad)).toBe(false);
	});

	it("RV-4.1 vocab, kanji, grammar and note notes carry their kind and chapter review tags, other notes none", async () => {
		const settings = demoSettings();
		const result = await fixtureBuild();
		const review: Record<string, string[]> = {};
		for (const [p, text] of result.files) {
			if (!p.endsWith(".md") || p.startsWith(`${settings.folders.templates}/`)) continue;
			const tags = (YAML.parse(text.split("---\n")[1] ?? "") as { tags?: string[] } | null)?.tags ?? [];
			const kind = classify({ path: p, tags }, settings) ?? "plain";
			review[kind] = [...(review[kind] ?? []), ...tags.filter((t) => t === "fukushuu" || t.startsWith("fukushuu/"))];
		}
		expect(review["vocab"]?.sort()).toEqual(["fukushuu/vocab/noun", "fukushuu/vocab/verb"]);
		expect(review["grammar"]).toEqual(["fukushuu/grammar"]);
		expect(review["note"]).toEqual(["fukushuu/note/plan", "fukushuu/chapter/scsa1c01"]);
		for (const kind of ["book", "chapter", "collection", "plain"]) expect(review[kind] ?? []).toEqual([]);
	});

	it("RV-4.2 sets Spaced Repetition's tagsToReview to Manabi's review tag", async () => {
		const source = await readSourceVault(path.join(FIXTURES, "vault"));
		const present = new Set([...source.config.present, "plugins/obsidian-spaced-repetition/main.js"]);
		const result = buildDemoVault({ ...source, config: { ...source.config, present } });
		const data = JSON.parse(result.files.get(".obsidian/plugins/obsidian-spaced-repetition/data.json") ?? "{}") as { settings?: Record<string, unknown> };
		expect(data.settings).toMatchObject({ flashcardTags: ["#ankikaado"], tagsToReview: ["#fukushuu"] });
	});

	it("RV-4.2 an invalid stored review tag gives the notes and tagsToReview the same fallback root", async () => {
		const source = await readSourceVault(path.join(FIXTURES, "vault"));
		const present = new Set([...source.config.present, "plugins/obsidian-spaced-repetition/main.js"]);
		const settings = demoSettings();
		settings.reviews.tag = `${settings.tagRoot}/review`;
		const result = buildDemoVault({ ...source, config: { ...source.config, present } }, settings);
		const data = JSON.parse(result.files.get(".obsidian/plugins/obsidian-spaced-repetition/data.json") ?? "{}") as { settings?: Record<string, unknown> };
		expect(data.settings).toMatchObject({ tagsToReview: ["#fukushuu"] });
		const notes = [...result.files.values()].join("\n");
		expect(notes).toContain("fukushuu/vocab/verb");
		expect(notes).not.toContain(`${settings.tagRoot}/review/`);
	});

	it("DB-8.1 two builds, also from notes and images in reverse order, give byte-identical files, copies and assets", async () => {
		const source = await readSourceVault(path.join(FIXTURES, "vault"));
		const vendor = await readVendor(path.join(FIXTURES, "vendor"), RELEASES, false);
		const reversed = { ...source, vendor, notes: new Map([...source.notes.entries()].reverse()), images: [...source.images].reverse() };
		const a = buildDemoVault(reversed);
		const b = buildDemoVault({ ...source, vendor });
		expect([...a.files.entries()]).toEqual([...b.files.entries()]);
		expect(a.copies).toEqual(b.copies);
		expect([...a.assets.entries()].map(([k, v]) => [k, Buffer.from(v)])).toEqual([...b.assets.entries()].map(([k, v]) => [k, Buffer.from(v)]));
		expect(a.assets.size).toBeGreaterThan(0);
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

/** A note's frontmatter as an object (empty when it has none). */
function frontmatterOf(text: string): Record<string, unknown> {
	const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
	return (match ? (YAML.parse(match[1] ?? "") as Record<string, unknown> | null) : null) ?? {};
}

function tagsOf(text: string): string[] {
	const tags = frontmatterOf(text)["tags"];
	return Array.isArray(tags) ? tags.map(String) : [];
}

/** SDD ADR-7: the removal decoys of the fixture vault, each as a test on a vault's files. */
const REMOVAL_DECOYS: ReadonlyArray<[string, (files: ReadonlyMap<string, string>) => boolean]> = [
	["a note without manabi/demo", (files) => [...files].some(([p, t]) => p === "Not in the demo.md" && tagsOf(t).length > 0 && !tagsOf(t).includes("manabi/demo"))],
	["a banner* cover property", (files) => [...files.values()].some((t) => Object.keys(frontmatterOf(t)).some((k) => k.startsWith("banner")))],
	["a cover image", (files) => files.has("Media/Banners/Cover A1.jpg")],
	["a PDF link", (files) => [...files.values()].some((t) => /\[\[[^\]]*\.pdf(\|[^\]]*)?\]\]/i.test(t))],
	["a PDF file", (files) => [...files.keys()].some((p) => p.toLowerCase().endsWith(".pdf"))],
	["sr-* review data", (files) => [...files.values()].some((t) => Object.keys(frontmatterOf(t)).some((k) => k.startsWith("sr-")))],
	["an SR comment", (files) => [...files.values()].some((t) => t.includes("<!--SR:"))],
	["a stale collection tag", (files) => [...files.values()].some((t) => t.includes("manabi/collection/elsewhere"))],
];

describe("DB-7.3 the fixture vault", () => {
	const notesOf = (files: ReadonlyMap<string, string>): Array<[string, string]> => [...files].filter(([p]) => p.endsWith(".md") && !p.startsWith(".obsidian/"));

	it("DB-7.3 is in Manabi's format: every note has a Manabi kind but the plain documentation notes, the selected notes carry manabi/demo", async () => {
		const settings = demoSettings();
		const notes = notesOf(await readTree(path.join(FIXTURES, "vault")));
		expect(notes.length).toBe(12);
		expect(notes.filter(([p, t]) => classify({ path: p, tags: tagsOf(t) }, settings) === null).map(([p]) => p)).toEqual([
			"サポート - (Support)/ドキュメント - (Documentation)/How to use Manabi.md",
			"サポート - (Support)/ドキュメント - (Documentation)/Vault Notes.md",
		]);
		const tagged = notes.filter(([, t]) => tagsOf(t).includes("manabi/demo")).map(([p]) => p);
		expect(tagged).toEqual(expect.arrayContaining(SELECTED));
		expect(notes.some(([, t]) => /kinko\/demo/.test(t) && !tagsOf(t).includes("manabi/demo"))).toBe(true);
		const codes = new Set(notes.map(([, t]) => frontmatterOf(t)["collection_code"]));
		expect(codes.has("elsewhere")).toBe(false);
	});

	it.each(REMOVAL_DECOYS)("DB-7.3 holds the removal decoy %s, and the expected output has none", async (_name, present) => {
		expect(present(await readTree(path.join(FIXTURES, "vault")))).toBe(true);
		expect(present(await readTree(path.join(FIXTURES, "expected")))).toBe(false);
	});
});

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

	it("copies files from the same path of the source, replaces old third-party files and still keeps Manabi's hand-copied files", async () => {
		const source = await tempDir();
		const target = await tempDir();
		await builtVault(target);
		await mkdir(path.join(target, ".obsidian/plugins/homepage"), { recursive: true });
		await writeFile(path.join(target, ".obsidian/plugins/homepage/main.js"), "old homepage");
		await mkdir(path.join(source, "Media"), { recursive: true });
		await writeFile(path.join(source, "Media/flag.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]));
		await writeVault(target, NEW, source, ["Media/flag.png"]);
		const tree = await readBytes(target);
		expect([...tree.keys()].sort()).toEqual([
			".obsidian/plugins/manabi/main.js",
			".obsidian/plugins/manabi/manifest.json",
			".obsidian/plugins/manabi/styles.css",
			"A/B.md",
			"Media/flag.png",
		]);
		expect(tree.get("Media/flag.png")).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]));
	});

	it("refuses to copy a symlinked or escaping source file and leaves the target alone", async () => {
		const source = await tempDir();
		const outside = await tempDir();
		await writeFile(path.join(outside, "secret.png"), "secret");
		await mkdir(path.join(source, "Media"), { recursive: true });
		await symlink(path.join(outside, "secret.png"), path.join(source, "Media/flag.png"));
		const target = await tempDir();
		await builtVault(target);
		await expect(writeVault(target, NEW, source, ["Media/flag.png"])).rejects.toThrow(/symbolic link/);
		await expect(writeVault(target, NEW, source, ["../secret.png"])).rejects.toThrow(/unsafe path/);
		expect((await readTree(target)).has("stale.md")).toBe(true);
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
	it.runIf(existsSync(DEMO_VAULT))("DB-1.5 DB-5.1 passes the guards: text files only, no banners, demo or old tags, links resolve, frontmatter parses, no finding in a note", async () => {
		const files = await readTree(DEMO_VAULT);
		for (const p of PLUGIN_FILES) files.delete(p);
		const templates = demoSettings().folders.templates;
		// SDD ADR-5: every .md that is not repo-provided counts as selected here.
		const selected = new Set([...files.keys()].filter((p) => p.endsWith(".md") && !isRepoNote(p, templates)));
		expect(selected.size).toBeGreaterThan(100);
		expect(vaultProblems(files, templates, [], [], selected)).toEqual([]);
	});

	it.runIf(existsSync(DEMO_VAULT))("git tracks every shipped file and ignores only Manabi's hand-copied plugin files", async () => {
		const shipped = [...(await readTree(DEMO_VAULT)).keys()].filter((p) => !PLUGIN_FILES.has(p)).map((p) => `manabi-demo/${p}`);
		const ignored = (paths: readonly string[]): string[] => {
			const run = spawnSync("git", ["check-ignore", "--no-index", "--stdin", "-z"], { cwd: REPO, input: paths.join("\0"), encoding: "utf8" });
			if (run.status !== 0 && run.status !== 1) throw new Error(run.stderr);
			return run.stdout.split("\0").filter((p) => p !== "");
		};
		expect(shipped.length).toBeGreaterThan(100);
		expect(ignored(shipped)).toEqual([]);
		const manabi = [...PLUGIN_FILES].map((p) => `manabi-demo/${p}`);
		expect(ignored(manabi).sort()).toEqual(manabi.sort());
	});

	it.runIf(existsSync(DEMO_VAULT))("opens its start layout on notes the demo ships", async () => {
		const files = await readTree(DEMO_VAULT);
		const opened = [...(files.get(".obsidian/workspace.json") ?? "").matchAll(/"file": "([^"]+)"/g)].map((m) => m[1] ?? "");
		expect(opened.length).toBeGreaterThan(0);
		expect(opened.filter((p) => !files.has(p))).toEqual([]);
	});

	it.runIf(existsSync(DEMO_VAULT))("DB-4.3 has a Manabi kind for every note outside the support and home notes, or is a plain note", async () => {
		const settings = demoSettings();
		const files = await readTree(DEMO_VAULT);
		const unclassified = [...files.entries()]
			.filter(([p]) => p.endsWith(".md") && p.includes("/") && !p.startsWith("サポート - (Support)/"))
			.filter(([p, text]) => {
				const fm = (YAML.parse(text.split("---\n")[1] ?? "") ?? {}) as Record<string, unknown> & { tags?: string[] };
				if (classify({ path: p, tags: fm.tags ?? [] }, settings) !== null) return false;
				const plain = (fm.tags ?? []).length === 0 && Object.keys(fm).every((k) => k === "tags") && !/(^|\s)#[^\s#]/.test(text);
				return !plain;
			})
			.map(([p]) => p);
		expect(unclassified).toEqual([]);
	});
});

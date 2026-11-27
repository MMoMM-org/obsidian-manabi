/** Theme, snippets and third-party plugins of the demo vault (scripts/demo-vault/config.ts). */

import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	PLUGINS,
	SNIPPETS,
	THEMES,
	adaptAppearance,
	adaptPluginData,
	allowlistedPaths,
	assertSafeIds,
	configFiles,
	readSourceConfig,
	settingsFindings,
	type DemoFacts,
	type SourceConfig,
} from "../../../scripts/demo-vault/config";
import { LOGO_IMAGE, navigatorSettings } from "../../../scripts/demo-vault/navigator";
import type { VendorPlugins } from "../../../scripts/demo-vault/vendor";

/** A logo snippet as the author's vault has it, with a tiny JPEG (only its header). */
const LOGO_CSS = `div[data-path="0-Vault-Logo"] {\n  background-image: url("data:image/jpeg;base64,/9j/4AAQSkZJRg==");\n}\n`;

function navigatorVendor(): VendorPlugins {
	const manifest = new TextEncoder().encode(JSON.stringify({ id: "notebook-navigator", name: "Notebook Navigator", version: "3.5.1" }));
	return new Map([["notebook-navigator", new Map([["main.js", new TextEncoder().encode("// nn")], ["manifest.json", manifest]])]]);
}

const FACTS: DemoFacts = {
	notes: ["Manabi.md", "サポート - (Support)/ドキュメント - (Documentation)/How to use Manabi.md", "個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)/Plan.md"],
	tags: new Set(["manabi/note", "ankikaado", "linker-include"]),
	flashcardTag: "ankikaado",
	reviewTag: null,
	home: "Manabi",
};

function adapt(id: string, data: Record<string, unknown>, themes = ["Catppuccin", "Minimal"]): { data: Record<string, unknown>; changes: string[] } {
	const changes: string[] = [];
	return { data: adaptPluginData(id, data, { facts: FACTS, themes, note: (c) => changes.push(c) }), changes };
}

describe("assertSafeIds", () => {
	it("accepts the allowlist and refuses ids with .., slashes or the Translate plugin", () => {
		expect(() => assertSafeIds([...THEMES, ...SNIPPETS, ...PLUGINS])).not.toThrow();
		for (const bad of ["..", ".", "../translate", "a/b", "homepage/..", "translate", "Translate", "", "a b"]) expect(() => assertSafeIds([bad])).toThrow(/Unsafe allowlist id/);
	});
});

describe("allowlistedPaths", () => {
	it("names only the allowlisted files: appearance, two themes, three snippets and six plugins", () => {
		const paths = allowlistedPaths();
		expect(paths).toContain("appearance.json");
		expect(paths).toContain("themes/Catppuccin/theme.css");
		// Read for the logo only, never shipped.
		expect(paths).toContain("snippets/Vault_Japanese_Logo.css");
		expect(SNIPPETS).not.toContain("Vault_Japanese_Logo");
		expect(paths).toContain("plugins/iconic/data.json");
		expect(paths.filter((p) => p.startsWith("plugins/")).map((p) => p.split("/")[1])).toEqual(
			expect.arrayContaining(["obsidian-spaced-repetition", "obsidian-style-settings", "obsidian-minimal-settings", "iconic", "homepage", "supercharged-links-obsidian"]),
		);
		expect(new Set(paths.filter((p) => p.startsWith("plugins/")).map((p) => p.split("/")[1])).size).toBe(6);
		expect(paths.some((p) => p.includes("translate") || p.endsWith("/"))).toBe(false);
	});
});

describe("readSourceConfig", () => {
	const temps: string[] = [];
	afterEach(async () => {
		for (const d of temps.splice(0)) await rm(d, { recursive: true, force: true });
	});

	it("reads the allowlisted settings and manifests, notes the code files and ignores everything else", async () => {
		const vault = await mkdtemp(path.join(os.tmpdir(), "manabi-config-"));
		temps.push(vault);
		const put = async (rel: string, text: string): Promise<void> => {
			await mkdir(path.dirname(path.join(vault, ".obsidian", rel)), { recursive: true });
			await writeFile(path.join(vault, ".obsidian", rel), text);
		};
		await put("plugins/homepage/main.js", "code");
		await put("plugins/homepage/data.json", "{}");
		await put("plugins/translate/data.json", '{"apiKey":"x"}');
		await put("snippets/MetaBind.css", "x");
		const config = await readSourceConfig(vault);
		expect([...config.present].sort()).toEqual(["plugins/homepage/data.json", "plugins/homepage/main.js"]);
		expect([...config.texts.keys()]).toEqual(["plugins/homepage/data.json"]);
	});

	async function vaultWithTranslate(): Promise<string> {
		const vault = await mkdtemp(path.join(os.tmpdir(), "manabi-config-"));
		temps.push(vault);
		await mkdir(path.join(vault, ".obsidian/plugins/translate"), { recursive: true });
		await writeFile(path.join(vault, ".obsidian/plugins/translate/data.json"), '{"apiKey":"SECRET"}');
		await writeFile(path.join(vault, ".obsidian/plugins/translate/main.js"), "code");
		await writeFile(path.join(vault, ".obsidian/plugins/translate/manifest.json"), "{}");
		return vault;
	}

	it("refuses an allowlisted plugin folder that is a symlink (e.g. homepage → translate)", async () => {
		const vault = await vaultWithTranslate();
		await symlink(path.join(vault, ".obsidian/plugins/translate"), path.join(vault, ".obsidian/plugins/homepage"));
		await expect(readSourceConfig(vault)).rejects.toThrow(/plugins\/homepage is a symbolic link/);
	});

	it("refuses an allowlisted file that is a symlink", async () => {
		const vault = await vaultWithTranslate();
		await mkdir(path.join(vault, ".obsidian/plugins/homepage"), { recursive: true });
		await symlink(path.join(vault, ".obsidian/plugins/translate/data.json"), path.join(vault, ".obsidian/plugins/homepage/data.json"));
		await expect(readSourceConfig(vault)).rejects.toThrow(/homepage\/data.json is a symbolic link/);
	});
});

describe("adaptAppearance", () => {
	it("keeps the shipped theme and enables only the shipped snippets", () => {
		const changes: string[] = [];
		const out = adaptAppearance(
			{ cssTheme: "Catppuccin", enabledCssSnippets: ["supercharged-links-gen", "custom-buttons", "MetaBind", "Vault_Japanese_Icon", "Vault_Japanese_Logo"] },
			["Catppuccin", "Minimal"],
			["Vault_Japanese_Icon", "Vault_Japanese_Logo", "supercharged-links-gen"],
			(c) => changes.push(c),
		);
		expect(out).toEqual({ cssTheme: "Catppuccin", enabledCssSnippets: ["supercharged-links-gen", "Vault_Japanese_Icon", "Vault_Japanese_Logo"] });
		expect(changes).toEqual(["snippet custom-buttons disabled (not shipped)", "snippet MetaBind disabled (not shipped)"]);
	});

	it("drops a theme the demo does not ship", () => {
		expect(adaptAppearance({ cssTheme: "AnuPpuccin" }, ["Minimal"], [], () => undefined)).toEqual({ enabledCssSnippets: [] });
	});
});

describe("adaptPluginData", () => {
	it("Spaced Repetition: Manabi's flashcard tag and separators; without a review tag (null), review tags only when the demo has them", () => {
		const { data, changes } = adapt("obsidian-spaced-repetition", {
			settings: { flashcardTags: ["#cards"], singleLineCardSeparator: "::", singleLineReversedCardSeparator: ":=:", tagsToReview: ["#fukushuu"], baseEase: 250 },
			buryDate: "2026-11-17",
			buryList: ["x"],
		});
		expect(data).toEqual({
			buryDate: "",
			settings: { flashcardTags: ["#ankikaado"], singleLineCardSeparator: ":::", singleLineReversedCardSeparator: ":=:", tagsToReview: ["#review"], baseEase: 250 },
			buryList: [],
		});
		expect(changes).toHaveLength(5);
		expect(adapt("obsidian-spaced-repetition", { settings: { tagsToReview: ["#manabi"] } }).data["settings"]).toMatchObject({ tagsToReview: ["#manabi"] });
	});

	it("RV-4.2 Spaced Repetition reviews Manabi's review tag from DemoFacts.reviewTag", () => {
		const changes: string[] = [];
		const facts: DemoFacts = { ...FACTS, reviewTag: "fukushuu" };
		const settings = { tagsToReview: ["#review", "#manabi"], baseEase: 250 };
		const data = adaptPluginData("obsidian-spaced-repetition", { settings }, { facts, themes: [], note: (c) => changes.push(c) });
		expect(data["settings"]).toMatchObject({ tagsToReview: ["#fukushuu"], baseEase: 250 });
		expect(changes).toContain('tagsToReview ["#review","#manabi"] → ["#fukushuu"]');
	});

	it("Homepage: every homepage opens the home note", () => {
		const { data } = adapt("homepage", { version: 4, homepages: { "Main Homepage": { value: "ホーム - ほーむ (Home)", kind: "File", openOnStartup: true } } });
		expect(data).toEqual({ version: 4, homepages: { "Main Homepage": { value: "Manabi", kind: "File", openOnStartup: true } } });
		const v5 = adapt("homepage", { version: 5, homepages: { Main: { value: "ホーム - ほーむ (Home).md", kind: "File" } } }).data;
		expect(v5).toEqual({ version: 5, homepages: { Main: { value: "Manabi.md", kind: "File" } } });
	});

	it("Iconic: keeps the rules that match a demo note, folder or tag, and icons of existing paths", () => {
		const rule = (name: string, source: string, operator: string, value: string): Record<string, unknown> => ({
			id: name,
			name,
			match: "all",
			conditions: [{ source, operator, value }],
			enabled: true,
			icon: "lucide-x",
		});
		const { data, changes } = adapt("iconic", {
			biggerIcons: "mobile",
			fileIcons: { "Manabi.md": { icon: "lucide-home" }, "Gone.md": { icon: "x" } },
			tagIcons: { ankikaado: { icon: "x" }, handsoff: { icon: "y" } },
			fileRules: [rule("DontTouch", "tags", "anyContain", "handsoff"), rule("Home", "name", "contains", "Home"), rule("Plan", "name", "contains", "Plan")],
			folderRules: [rule("Support", "name", "contains", "Support"), rule("Inbox", "name", "contains", "Inbox"), rule("Learning", "name", "contains", "Personal Learning")],
		});
		expect((data["fileRules"] as Array<{ name: string }>).map((r) => r.name)).toEqual(["Plan"]);
		expect((data["folderRules"] as Array<{ name: string }>).map((r) => r.name)).toEqual(["Support", "Learning"]);
		expect(data["fileIcons"]).toEqual({ "Manabi.md": { icon: "lucide-home" } });
		expect(data["tagIcons"]).toEqual({ ankikaado: { icon: "x" } });
		expect(data["biggerIcons"]).toBe("mobile");
		expect(changes).toHaveLength(5);
	});

	it("Style Settings: keeps only the sections of shipped themes", () => {
		const { data, changes } = adapt(
			"obsidian-style-settings",
			{ "anuppuccin-theme-settings@@anp-print": true, "catppuccin-tag-styles@@ctp-tag-pill": true, "minimal-style@@trim-cols": false },
			["Catppuccin"],
		);
		expect(data).toEqual({ "catppuccin-tag-styles@@ctp-tag-pill": true });
		expect(changes).toHaveLength(2);
	});

	it("leaves other plugins' settings alone", () => {
		expect(adapt("obsidian-minimal-settings", { lineWidth: 40 }).data).toEqual({ lineWidth: 40 });
	});
});

describe("settingsFindings", () => {
	it("finds secret-like keys with values, absolute and file paths, and email addresses", () => {
		expect(
			settingsFindings({ apiKey: "abc", token: "", nested: { list: ["/Users/me/vault", "C:\\Users\\me", "file:///x"] }, contact: "me@example.org", ok: "Manabi" }),
		).toEqual(["$.apiKey: secret-like key with a value", "$.nested.list[0]: absolute path \"/Users/me/vault\"", "$.nested.list[1]: absolute path \"C:\\\\Users\\\\me\"", "$.nested.list[2]: absolute path \"file:///x\"", "$.contact: email address"]);
	});

	it("finds secret-like key names: camelCase …Key, private, access, pat", () => {
		const findings = settingsFindings({ licenseKey: "x", private_key: "y", accessToken: "z", "pat": "p", hotkey: "Mod+K", useCustomHotkeys: true, clozePatterns: ["=="] });
		expect(findings).toEqual([
			"$.licenseKey: secret-like key with a value",
			"$.private_key: secret-like key with a value",
			"$.accessToken: secret-like key with a value",
			"$.pat: secret-like key with a value",
		]);
	});

	it("finds token-shaped values under any key", () => {
		const values = {
			a: "sk-abcdefghijklmnopqrstuv",
			b: "ghp_abcdefghijklmnopqrstuvwxyz0123",
			c: "github_pat_11ABCDEFG0123456789_abcdef",
			d: "xoxb-1234567890-abcdef",
			e: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlX2hlcmU",
			f: "0123456789abcdef0123456789abcdef",
			g: "QWxhZGRpbjpvcGVuIHNlc2FtZQ9YWJjZGVm",
			h: "lucide-japanese-yen",
			i: "https://github.com/mdelobelle/mdelobelle/tree/main",
			j: "PrevDeckComplete_Sequential",
		};
		expect(settingsFindings(values)).toEqual([
			"$.a: looks like an sk- API key",
			"$.b: looks like a GitHub token",
			"$.c: looks like a GitHub token",
			"$.d: looks like a Slack token",
			"$.e: looks like a JWT",
			"$.f: looks like a long hex string",
			"$.g: looks like an encoded secret (32+ characters without spaces)",
		]);
	});

	it("accepts hex digests under hash keys (Manabi's template hashes), and only there", () => {
		const hex = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
		expect(settingsFindings({ entries: { vocab: { writtenHash: hex, skippedHashes: [hex] } } })).toEqual([]);
		expect(settingsFindings({ value: hex })).toEqual(["$.value: looks like a long hex string"]);
		expect(settingsFindings({ writtenHash: "ghp_abcdefghijklmnopqrstuvwxyz0123" })).toEqual(["$.writtenHash: looks like a GitHub token"]);
	});

	it("accepts plain settings such as glob patterns and colours", () => {
		expect(settingsFindings({ noteFoldersToIgnore: ["**/*.excalidraw.md"], color: "#41A3F3", authorUrl: "https://example.org", editLaterTag: "#edit-later" })).toEqual([]);
	});
});

function source(entries: Record<string, string | null>): SourceConfig {
	const texts = new Map<string, string>();
	for (const [k, v] of Object.entries(entries)) if (v !== null) texts.set(k, v);
	return { texts, present: new Set(Object.keys(entries)) };
}

describe("configFiles", () => {
	const manifest = (name: string, version: string): string => JSON.stringify({ name, version });
	const full = source({
		"appearance.json": JSON.stringify({ cssTheme: "Catppuccin", enabledCssSnippets: ["MetaBind", "Vault_Japanese_Icon", "Vault_Japanese_Logo"] }),
		"themes/Catppuccin/theme.css": null,
		"themes/Catppuccin/manifest.json": manifest("Catppuccin", "0.4.42"),
		"snippets/Vault_Japanese_Icon.css": null,
		"snippets/Vault_Japanese_Logo.css": LOGO_CSS,
		"plugins/homepage/main.js": null,
		"plugins/homepage/manifest.json": manifest("Homepage", "4.2.2"),
		"plugins/homepage/styles.css": null,
		"plugins/homepage/data.json": JSON.stringify({ homepages: { Main: { value: "Home", kind: "File" } } }),
		"plugins/iconic/manifest.json": manifest("Iconic", "1.1.1"),
		"plugins/iconic/data.json": "{}",
	});

	it("ships complete components only and enables Manabi and them, but never the logo snippet", () => {
		const out = configFiles(full, FACTS);
		expect(out.copies).toEqual([
			".obsidian/plugins/homepage/main.js",
			".obsidian/plugins/homepage/manifest.json",
			".obsidian/plugins/homepage/styles.css",
			".obsidian/snippets/Vault_Japanese_Icon.css",
			".obsidian/themes/Catppuccin/manifest.json",
			".obsidian/themes/Catppuccin/theme.css",
		]);
		expect(out.components).toEqual([
			{ kind: "theme", id: "Catppuccin", name: "Catppuccin", version: "0.4.42" },
			{ kind: "plugin", id: "homepage", name: "Homepage", version: "4.2.2" },
		]);
		expect(JSON.parse(out.files.get(".obsidian/community-plugins.json") ?? "")).toEqual(["manabi", "homepage"]);
		expect(JSON.parse(out.files.get(".obsidian/appearance.json") ?? "")).toEqual({ cssTheme: "Catppuccin", enabledCssSnippets: ["Vault_Japanese_Icon"] });
		expect(JSON.parse(out.files.get(".obsidian/plugins/homepage/data.json") ?? "")).toEqual({ homepages: { Main: { value: "Manabi", kind: "File" } } });
		expect(out.files.has(".obsidian/plugins/iconic/data.json")).toBe(false);
		expect([...out.files.keys()].some((p) => p.startsWith("0-Vault-Logo/"))).toBe(false);
		expect(out.assets.size).toBe(0);
		expect(out.skipped).toContain("plugin iconic: main.js missing in the source vault");
		expect(out.skipped).toContain("plugin notebook-navigator: not vendored (npm run vendor)");
	});

	it("ships a vendored Notebook Navigator with the snippet's logo as its banner, enabled after the source plugins", () => {
		const out = configFiles(full, FACTS, navigatorVendor());
		expect([...out.assets.keys()]).toEqual([
			".obsidian/plugins/notebook-navigator/main.js",
			".obsidian/plugins/notebook-navigator/manifest.json",
			LOGO_IMAGE,
		]);
		expect([...(out.assets.get(LOGO_IMAGE) ?? [])].slice(0, 2)).toEqual([0xff, 0xd8]);
		expect(out.components).toContainEqual({ kind: "plugin", id: "notebook-navigator", name: "Notebook Navigator", version: "3.5.1" });
		expect(JSON.parse(out.files.get(".obsidian/community-plugins.json") ?? "")).toEqual(["manabi", "homepage", "notebook-navigator"]);
		const data = JSON.parse(out.files.get(".obsidian/plugins/notebook-navigator/data.json") ?? "");
		expect(data).toEqual(navigatorSettings(LOGO_IMAGE));
		expect(data.vaultProfiles[0].navigationBanner).toBe(LOGO_IMAGE);
	});

	it("ships Notebook Navigator without a banner when the source lacks the logo snippet", () => {
		const noLogo = source({ "appearance.json": "{}" });
		const out = configFiles(noLogo, FACTS, navigatorVendor());
		expect(out.assets.has(LOGO_IMAGE)).toBe(false);
		expect(JSON.parse(out.files.get(".obsidian/plugins/notebook-navigator/data.json") ?? "").vaultProfiles[0].navigationBanner).toBeUndefined();
		expect(out.skipped).toContain("logo banner: snippet Vault_Japanese_Logo missing in the source vault");
	});

	it("refuses settings that still hold a secret, a path or an email address after adapting", () => {
		const leaky = source({ "plugins/homepage/main.js": null, "plugins/homepage/manifest.json": "{}", "plugins/homepage/data.json": JSON.stringify({ dir: "/Volumes/x" }) });
		expect(() => configFiles(leaky, FACTS)).toThrow(/absolute path/);
	});
});

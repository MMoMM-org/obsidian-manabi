/** Theme, snippets and third-party plugins of the demo vault (scripts/demo-vault/config.ts). */

import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	NEVER_SHIP,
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
import { navigatorSettings } from "../../../scripts/demo-vault/navigator";
import type { VendorPlugins } from "../../../scripts/demo-vault/vendor";

/** The vault logo the source vault's Notebook Navigator settings name as their banner. */
const LOGO_IMAGE = "学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/画像 - がぞう (Images)/Vault Logo.jpg";
/** Notebook Navigator's settings in the source vault: the author's banner and settings the demo does not take. */
const SOURCE_NAVIGATOR = JSON.stringify({ showTags: true, startView: "files", vaultProfiles: [{ id: "default", name: "Default", navigationBanner: LOGO_IMAGE }] });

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
	images: [LOGO_IMAGE, "Media/Images/flag.png"],
};

function adapt(id: string, data: Record<string, unknown>, themes = ["Catppuccin", "Minimal"]): { data: Record<string, unknown>; changes: string[] } {
	const changes: string[] = [];
	return { data: adaptPluginData(id, data, { facts: FACTS, themes, note: (c) => changes.push(c) }), changes };
}

/** The plugins and snippet the demo dropped (SDD ADR-6). */
const DROPPED = ["iconic", "supercharged-links-obsidian", "supercharged-links-gen"];

describe("assertSafeIds", () => {
	it("accepts the allowlist and refuses ids with .., slashes or the Translate plugin", () => {
		expect(() => assertSafeIds([...THEMES, ...SNIPPETS, ...PLUGINS])).not.toThrow();
		for (const bad of ["..", ".", "../translate", "a/b", "homepage/..", "translate", "Translate", "", "a b"]) expect(() => assertSafeIds([bad])).toThrow(/Unsafe allowlist id/);
	});

	it("DB-6.2 refuses every never-ship id, in any case", () => {
		expect(NEVER_SHIP).toEqual(["translate", "iconic", "supercharged-links-obsidian", "folder-notes", "custom-sort", "virtual-linker"]);
		for (const id of NEVER_SHIP) {
			expect(() => assertSafeIds([id]), id).toThrow(/Unsafe allowlist id/);
			expect(() => assertSafeIds([id.toUpperCase()]), id).toThrow(/Unsafe allowlist id/);
		}
	});
});

describe("allowlistedPaths", () => {
	it("names only the allowlisted files: appearance, hotkeys, the plugin list, two themes, two snippets, five plugins and Notebook Navigator's settings", () => {
		const paths = allowlistedPaths();
		expect(paths).toContain("appearance.json");
		expect(paths).toContain("themes/Catppuccin/theme.css");
		// Read for the banner only; the demo writes its own settings.
		expect(paths).toContain("plugins/notebook-navigator/data.json");
		expect(paths).toContain("plugins/homepage/data.json");
		expect(paths.filter((p) => p.startsWith("plugins/")).map((p) => p.split("/")[1])).toEqual(
			expect.arrayContaining(["obsidian-spaced-repetition", "obsidian-style-settings", "obsidian-minimal-settings", "homepage", "obsidian-another-quick-switcher"]),
		);
		expect(new Set(paths.filter((p) => p.startsWith("plugins/")).map((p) => p.split("/")[1])).size).toBe(6);
		expect(paths).toEqual(expect.arrayContaining(["hotkeys.json", "community-plugins.json", "snippets/Quick_Switcher_Prefixes.css"]));
		expect(paths.some((p) => p.includes("translate") || p.endsWith("/"))).toBe(false);
	});

	it("no longer reads the logo snippet: the banner comes from Notebook Navigator's settings", () => {
		expect(allowlistedPaths().filter((p) => p.includes("Vault_Japanese_Logo"))).toEqual([]);
		expect(SNIPPETS).not.toContain("Vault_Japanese_Logo");
	});

	it("DB-6.2 holds no Iconic, Supercharged Links or other never-ship plugin or snippet", () => {
		for (const id of DROPPED) {
			expect(PLUGINS, id).not.toContain(id);
			expect(SNIPPETS, id).not.toContain(id);
		}
		const segments = allowlistedPaths().flatMap((p) => p.replace(/\.css$/, "").split("/"));
		for (const id of [...DROPPED, ...NEVER_SHIP]) expect(segments, id).not.toContain(id);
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
			["Vault_Japanese_Icon", "Vault_Japanese_Logo"],
			(c) => changes.push(c),
		);
		expect(out).toEqual({ cssTheme: "Catppuccin", enabledCssSnippets: ["Vault_Japanese_Icon", "Vault_Japanese_Logo"] });
		expect(changes).toEqual([
			"snippet supercharged-links-gen disabled (not shipped)",
			"snippet custom-buttons disabled (not shipped)",
			"snippet MetaBind disabled (not shipped)",
		]);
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

	it("passes an Obsidian hotkey's key name, but not a key beside other values", () => {
		const hotkeys = { up: [{ modifiers: ["Mod"], key: "p" }], open: [{ modifiers: [], key: "Enter", hideHotkeyGuide: true }] };
		expect(settingsFindings({ hotkeys })).toEqual([]);
		expect(settingsFindings({ x: { modifiers: ["Mod"], key: "p", note: "text" }, y: { modifiers: ["Hyper"], key: "p" } })).toEqual([
			"$.x.key: secret-like key with a value",
			"$.y.key: secret-like key with a value",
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
		"appearance.json": JSON.stringify({ cssTheme: "Catppuccin", enabledCssSnippets: ["MetaBind", "Vault_Japanese_Icon"] }),
		"themes/Catppuccin/theme.css": null,
		"themes/Catppuccin/manifest.json": manifest("Catppuccin", "0.4.42"),
		"snippets/Vault_Japanese_Icon.css": null,
		"plugins/notebook-navigator/data.json": SOURCE_NAVIGATOR,
		"plugins/homepage/main.js": null,
		"plugins/homepage/manifest.json": manifest("Homepage", "4.2.2"),
		"plugins/homepage/styles.css": null,
		"plugins/homepage/data.json": JSON.stringify({ homepages: { Main: { value: "Home", kind: "File" } } }),
		"plugins/obsidian-style-settings/manifest.json": manifest("Style Settings", "1.0.9"),
		"plugins/obsidian-style-settings/data.json": "{}",
	});

	it("ships complete components only and enables Manabi and them", () => {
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
		expect(out.files.has(".obsidian/plugins/obsidian-style-settings/data.json")).toBe(false);
		expect(out.files.has(".obsidian/plugins/notebook-navigator/data.json")).toBe(false);
		expect(out.banner).toBeNull();
		expect(out.assets.size).toBe(0);
		expect(out.skipped).toContain("plugin obsidian-style-settings: main.js missing in the source vault");
		expect(out.skipped).toContain("plugin notebook-navigator: not vendored (npm run vendor)");
	});

	describe("hotkeys", () => {
		const AQS = "obsidian-another-quick-switcher";
		const hotkeys = {
			[`${AQS}:search-command_kanji-search`]: [{ modifiers: ["Mod", "Shift"], key: "K" }],
			"switcher:open": [],
			"various-complements:reload-custom-dictionaries": [],
			"homepage:open-homepage": [{ modifiers: ["Mod"], key: "H" }],
		};
		const withHotkeys = (extra: Record<string, string | null>): SourceConfig =>
			source({
				"appearance.json": "{}",
				"hotkeys.json": JSON.stringify(hotkeys),
				"community-plugins.json": JSON.stringify([AQS, "various-complements", "homepage"]),
				"plugins/homepage/main.js": null,
				"plugins/homepage/manifest.json": manifest("Homepage", "4.6.0"),
				...extra,
			});

		it("keeps the hotkeys of core commands and shipped plugins and drops those of plugins the demo does not ship", () => {
			const out = configFiles(withHotkeys({ [`plugins/${AQS}/main.js`]: null, [`plugins/${AQS}/manifest.json`]: manifest("Another Quick Switcher", "14.9.0") }), FACTS);
			expect(JSON.parse(out.files.get(".obsidian/hotkeys.json") ?? "")).toEqual({
				[`${AQS}:search-command_kanji-search`]: [{ modifiers: ["Mod", "Shift"], key: "K" }],
				"switcher:open": [],
				"homepage:open-homepage": [{ modifiers: ["Mod"], key: "H" }],
			});
			expect(out.changes).toContain("hotkeys.json: various-complements:reload-custom-dictionaries removed (plugin not shipped)");
		});

		it("drops the hotkeys of an allowlisted plugin that is not shipped", () => {
			const out = configFiles(withHotkeys({}), FACTS);
			expect(Object.keys(JSON.parse(out.files.get(".obsidian/hotkeys.json") ?? ""))).toEqual(["switcher:open", "homepage:open-homepage"]);
		});

		it.each([
			["a value that is no list", { "app:x": "secret" }],
			["an unknown field", { "app:x": [{ modifiers: [], key: "K", token: "abc" }] }],
			["an unknown modifier", { "app:x": [{ modifiers: ["Hyper"], key: "K" }] }],
			["a long key", { "app:x": [{ modifiers: [], key: "sk-0123456789abcdef" }] }],
		])("refuses a hotkeys file with %s", (_name, file) => {
			expect(() => configFiles(source({ "appearance.json": "{}", "hotkeys.json": JSON.stringify(file) }), FACTS)).toThrow(/is not a list of hotkeys/);
		});

		it("writes no hotkeys file when the source vault has none", () => {
			expect(configFiles(full, FACTS).files.has(".obsidian/hotkeys.json")).toBe(false);
		});
	});

	it("ships a vendored Notebook Navigator with the source vault's banner, enabled after the source plugins", () => {
		const out = configFiles(full, FACTS, navigatorVendor());
		expect([...out.assets.keys()]).toEqual([".obsidian/plugins/notebook-navigator/main.js", ".obsidian/plugins/notebook-navigator/manifest.json"]);
		expect(out.copies).toContain(LOGO_IMAGE);
		expect(out.banner).toBe(LOGO_IMAGE);
		expect(out.components).toContainEqual({ kind: "plugin", id: "notebook-navigator", name: "Notebook Navigator", version: "3.5.1" });
		expect(JSON.parse(out.files.get(".obsidian/community-plugins.json") ?? "")).toEqual(["manabi", "homepage", "notebook-navigator"]);
		const data = JSON.parse(out.files.get(".obsidian/plugins/notebook-navigator/data.json") ?? "");
		// Only the banner comes from the source; the other settings stay the demo's.
		expect(data).toEqual(navigatorSettings(LOGO_IMAGE));
		expect(data.vaultProfiles[0].navigationBanner).toBe(LOGO_IMAGE);
	});

	it.each([
		["no Notebook Navigator settings", source({ "appearance.json": "{}" }), FACTS, "banner: no Notebook Navigator settings in the source vault"],
		[
			"settings without a banner",
			source({ "appearance.json": "{}", "plugins/notebook-navigator/data.json": JSON.stringify({ vaultProfiles: [{ id: "default" }] }) }),
			FACTS,
			"banner: the source vault's Notebook Navigator settings name no banner",
		],
		[
			"a banner image the source vault lacks",
			source({ "appearance.json": "{}", "plugins/notebook-navigator/data.json": SOURCE_NAVIGATOR }),
			{ ...FACTS, images: [] },
			`banner: ${LOGO_IMAGE}, named in the source vault's Notebook Navigator settings, is missing in the source vault`,
		],
	])("ships Notebook Navigator without a banner with %s, and says so", (_name, config, facts, skipped) => {
		const out = configFiles(config, facts, navigatorVendor());
		expect(out.banner).toBeNull();
		expect(out.copies).not.toContain(LOGO_IMAGE);
		expect(JSON.parse(out.files.get(".obsidian/plugins/notebook-navigator/data.json") ?? "")).toEqual(navigatorSettings(null));
		expect(out.skipped).toContain(skipped);
	});

	it("refuses an unsafe banner path in the source vault's Notebook Navigator settings", () => {
		for (const bad of ["../outside.jpg", "/Volumes/x/logo.jpg", "Media/logo.pdf"]) {
			const config = source({ "appearance.json": "{}", "plugins/notebook-navigator/data.json": JSON.stringify({ vaultProfiles: [{ navigationBanner: bad }] }) });
			expect(() => configFiles(config, { ...FACTS, images: [bad] }, navigatorVendor()), bad).toThrow(/Refusing Notebook Navigator banner/);
		}
	});

	it("refuses settings that still hold a secret, a path or an email address after adapting", () => {
		const leaky = source({ "plugins/homepage/main.js": null, "plugins/homepage/manifest.json": "{}", "plugins/homepage/data.json": JSON.stringify({ dir: "/Volumes/x" }) });
		expect(() => configFiles(leaky, FACTS)).toThrow(/absolute path/);
	});
});

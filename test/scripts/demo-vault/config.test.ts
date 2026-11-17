/** Theme, snippets and third-party plugins of the demo vault (scripts/demo-vault/config.ts). */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	adaptAppearance,
	adaptPluginData,
	allowlistedPaths,
	configFiles,
	readSourceConfig,
	settingsFindings,
	type DemoFacts,
	type SourceConfig,
} from "../../../scripts/demo-vault/config";

const FACTS: DemoFacts = {
	notes: ["Manabi.md", "サポート - (Support)/ドキュメント - (Documentation)/How to use Manabi.md", "個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)/Plan.md"],
	tags: new Set(["manabi/note", "ankikaado", "linker-include"]),
	flashcardTag: "ankikaado",
	home: "Manabi",
};

function adapt(id: string, data: Record<string, unknown>, themes = ["Catppuccin", "Minimal"]): { data: Record<string, unknown>; changes: string[] } {
	const changes: string[] = [];
	return { data: adaptPluginData(id, data, { facts: FACTS, themes, note: (c) => changes.push(c) }), changes };
}

describe("allowlistedPaths", () => {
	it("names only the allowlisted files: appearance, two themes, three snippets and six plugins", () => {
		const paths = allowlistedPaths();
		expect(paths).toContain("appearance.json");
		expect(paths).toContain("themes/Catppuccin/theme.css");
		expect(paths).toContain("snippets/Vault_Japanese_Logo.css");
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
	it("Spaced Repetition: Manabi's flashcard tag and separators; review tags only when the demo has them", () => {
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
		"appearance.json": JSON.stringify({ cssTheme: "Catppuccin", enabledCssSnippets: ["MetaBind", "Vault_Japanese_Logo"] }),
		"themes/Catppuccin/theme.css": null,
		"themes/Catppuccin/manifest.json": manifest("Catppuccin", "0.4.42"),
		"snippets/Vault_Japanese_Logo.css": null,
		"plugins/homepage/main.js": null,
		"plugins/homepage/manifest.json": manifest("Homepage", "4.2.2"),
		"plugins/homepage/styles.css": null,
		"plugins/homepage/data.json": JSON.stringify({ homepages: { Main: { value: "Home", kind: "File" } } }),
		"plugins/iconic/manifest.json": manifest("Iconic", "1.1.1"),
		"plugins/iconic/data.json": "{}",
	});

	it("ships complete components only, enables Manabi and them, and adds the logo folder", () => {
		const out = configFiles(full, FACTS);
		expect(out.copies).toEqual([
			".obsidian/plugins/homepage/main.js",
			".obsidian/plugins/homepage/manifest.json",
			".obsidian/plugins/homepage/styles.css",
			".obsidian/snippets/Vault_Japanese_Logo.css",
			".obsidian/themes/Catppuccin/manifest.json",
			".obsidian/themes/Catppuccin/theme.css",
		]);
		expect(out.components).toEqual([
			{ kind: "theme", id: "Catppuccin", name: "Catppuccin", version: "0.4.42" },
			{ kind: "plugin", id: "homepage", name: "Homepage", version: "4.2.2" },
		]);
		expect(JSON.parse(out.files.get(".obsidian/community-plugins.json") ?? "")).toEqual(["manabi", "homepage"]);
		expect(JSON.parse(out.files.get(".obsidian/appearance.json") ?? "")).toEqual({ cssTheme: "Catppuccin", enabledCssSnippets: ["Vault_Japanese_Logo"] });
		expect(JSON.parse(out.files.get(".obsidian/plugins/homepage/data.json") ?? "")).toEqual({ homepages: { Main: { value: "Manabi", kind: "File" } } });
		expect(out.files.has(".obsidian/plugins/iconic/data.json")).toBe(false);
		expect(out.files.get("0-Vault-Logo/.gitkeep")).toBe("");
		expect(out.skipped).toContain("plugin iconic: main.js missing in the source vault");
	});

	it("refuses settings that still hold a secret, a path or an email address after adapting", () => {
		const leaky = source({ "plugins/homepage/main.js": null, "plugins/homepage/manifest.json": "{}", "plugins/homepage/data.json": JSON.stringify({ dir: "/Volumes/x" }) });
		expect(() => configFiles(leaky, FACTS)).toThrow(/absolute path/);
	});
});

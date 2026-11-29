/** The demo vault's own files (scripts/demo-vault/vault.ts). */

import { describe, expect, it } from "vitest";
import { migrate } from "../../../src/core/settings";
import { syncHash } from "../../../src/core/template/hash";
import { TEMPLATE_IDS } from "../../../src/services/TemplateCatalogue";
import { romajiTableNote } from "../../../scripts/demo-vault/romaji-table";
import { PLUGIN_DIR, README_TITLE, defaultTemplates, demoSettings, documentationNotes, readmeText, scaffoldFiles, yamlPort } from "../../../scripts/demo-vault/vault";

const settings = demoSettings();
const templates = defaultTemplates();
const files = scaffoldFiles(settings, templates, yamlPort);

describe("scaffoldFiles", () => {
	it("leaves the plugin list, appearance and README to the build", () => {
		for (const p of [".obsidian/community-plugins.json", ".obsidian/appearance.json", "README.md"]) expect(files.has(p)).toBe(false);
	});

	it("writes the demo's Obsidian settings: properties hidden in notes, new notes in the inbox, core plugins, page preview", () => {
		expect(JSON.parse(files.get(".obsidian/app.json") ?? "")).toEqual({ propertiesInDocument: "hidden", newFileLocation: "folder", newFileFolderPath: "受信箱 - じゅしんばこ (Inbox)" });
		const core = JSON.parse(files.get(".obsidian/core-plugins.json") ?? "") as Record<string, boolean>;
		for (const id of ["file-explorer", "backlink", "outgoing-link", "daily-notes", "templates", "properties", "page-preview", "bases"]) expect(core[id]).toBe(true);
		for (const id of ["slash-command", "publish", "workspaces"]) expect(core[id]).toBe(false);
		expect(JSON.parse(files.get(".obsidian/page-preview.json") ?? "")).toEqual({ editor: false });
	});

	it("writes a data.json that Manabi's migrate keeps unchanged, initialised and with the written template hashes", () => {
		const data: unknown = JSON.parse(files.get(`${PLUGIN_DIR}/data.json`) ?? "");
		expect(migrate(data)).toEqual({ newerVersion: false, data });
		expect(data).toMatchObject({ initState: "done", settings: { folders: settings.folders, languages: { native: "de" } } });
		for (const id of TEMPLATE_IDS) {
			expect((data as { templates: { entries: Record<string, { writtenHash: string }> } }).templates.entries[id]?.writtenHash).toBe(syncHash(templates[id]));
		}
	});

	it("writes every template into the template folder and the home note into the home folder", () => {
		for (const id of TEMPLATE_IDS) expect(files.get(`${settings.folders.templates}/${id}.md`)).toBe(templates[id]);
		expect(files.get("Manabi.md")).toBe("---\ncssclasses:\n  - manabi-home\n---\n\n```manabi-home\n```\n");
	});

	it("ignores the hand-copied plugin files, the mobile workspace and the trash, not the desktop layout", () => {
		const ignore = (files.get(".gitignore") ?? "").split("\n");
		for (const line of [".obsidian/plugins/manabi/main.js", ".obsidian/plugins/manabi/manifest.json", ".obsidian/plugins/manabi/styles.css", ".obsidian/workspace-mobile.json", ".trash/"]) {
			expect(ignore).toContain(line);
		}
		expect(ignore.filter((line) => line.includes("workspace.json") || line.includes("workspace*"))).toEqual([]);
	});

	it("writes the author's start layout: Notebook Navigator in the left sidebar, the right sidebar collapsed, no recent files", () => {
		const layout = JSON.parse(files.get(".obsidian/workspace.json") ?? "") as Record<string, unknown> & {
			left: { children: Array<{ children: Array<{ state: { type: string } }> }> };
			right: { collapsed: boolean };
		};
		expect(layout.left.children[0]?.children.map((leaf) => leaf.state.type)).toContain("notebook-navigator");
		expect(layout.right.collapsed).toBe(true);
		expect(layout).not.toHaveProperty("lastOpenFiles");
	});
});

describe("readmeText", () => {
	const homepage = { kind: "plugin" as const, id: "homepage", name: "Homepage", version: "4.2.2" };
	const theme = { kind: "theme" as const, id: "Catppuccin", name: "Catppuccin", version: "0.4.42" };

	it("lists the shipped plugins, theme and snippets and where Manabi's own files come from (the release ZIP, or copied by hand)", () => {
		const text = readmeText({ components: [homepage, theme], images: [], snippets: ["Vault_Japanese_Icon"] });
		expect(text.split("\n", 1)[0]).toBe(README_TITLE);
		expect(text).toContain("- Homepage 4.2.2");
		expect(text).toContain("Themes (Catppuccin is active)");
		expect(text).toContain("`Vault_Japanese_Icon`: the vault icon");
		expect(text).not.toContain("Notebook Navigator");
		expect(text).toContain("THIRD-PARTY-NOTICES.md");
		expect(text).toContain("## Manabi in this vault");
		expect(text).toContain("manabi-demo.zip");
		expect(text).toContain("releases/latest");
		expect(text).not.toContain("Icons8");
	});

	it("says that Notebook Navigator replaces the file explorer and shows the logo as its banner", () => {
		const navigator = { kind: "plugin" as const, id: "notebook-navigator", name: "Notebook Navigator", version: "3.5.1" };
		const text = readmeText({ components: [navigator, theme], images: [], snippets: [], logo: "Media/Vault Logo.jpg" });
		expect(text).toContain("- Notebook Navigator 3.5.1");
		expect(text).toContain("(Notebook Navigator from its release)");
		expect(text).toContain("Notebook Navigator replaces the file explorer and shows the vault logo (`Media/Vault Logo.jpg`) as its banner.");
	});

	it("credits Icons8 when an icons8 image is copied", () => {
		const text = readmeText({ components: [], images: ["Media/Images/icons8-japan-48.png"], snippets: [] });
		expect(text).toContain("Flag icons by [Icons8](https://icons8.com).");
		expect(text).not.toContain("## Installed plugins");
	});
});

describe("documentationNotes", () => {
	it("places the repo-authored notes into the documentation folder, with frontmatter and no old-schema tags", () => {
		const notes = documentationNotes();
		expect([...notes.keys()]).toEqual([
			"サポート - (Support)/ドキュメント - (Documentation)/How to use Manabi.md",
			"サポート - (Support)/ドキュメント - (Documentation)/How-To AI Prompt.md",
			"サポート - (Support)/ドキュメント - (Documentation)/Romaji input table.md",
		]);
		expect(notes.get("サポート - (Support)/ドキュメント - (Documentation)/Romaji input table.md")).toBe(romajiTableNote());
		for (const text of notes.values()) {
			expect(text.startsWith("---\ntags:\n  - documentation\n")).toBe(true);
			expect(text).not.toMatch(/kinko\/|nihongo\/|Nihongo[A-Z]|Translation(English|Native)/);
		}
	});
});

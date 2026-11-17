/** The demo vault's own files (scripts/demo-vault/vault.ts). */

import { describe, expect, it } from "vitest";
import { migrate } from "../../../src/core/settings";
import { syncHash } from "../../../src/core/template/hash";
import { TEMPLATE_IDS } from "../../../src/services/TemplateCatalogue";
import { PLUGIN_DIR, defaultTemplates, demoSettings, scaffoldFiles, yamlPort } from "../../../scripts/demo-vault/vault";

const settings = demoSettings();
const templates = defaultTemplates();
const files = scaffoldFiles(settings, templates, yamlPort);

describe("scaffoldFiles", () => {
	it("enables only Manabi", () => {
		expect(JSON.parse(files.get(".obsidian/community-plugins.json") ?? "")).toEqual(["manabi"]);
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

	it("ignores the hand-copied plugin files, the workspace and the trash", () => {
		const ignore = files.get(".gitignore") ?? "";
		for (const line of [".obsidian/plugins/manabi/main.js", ".obsidian/plugins/manabi/manifest.json", ".obsidian/plugins/manabi/styles.css", ".obsidian/workspace*.json", ".trash/"]) {
			expect(ignore.split("\n")).toContain(line);
		}
	});
});

/** Plugin settings lifecycle: `data.json` goes through `migrate()`. */

import { describe, expect, it, vi } from "vitest";
import { defaultData } from "../src/core/settings";
import ManabiPlugin from "../src/main";
import { App, Notice } from "./__mocks__/obsidian";

function makePlugin(stored: unknown): ManabiPlugin {
	const plugin = new ManabiPlugin(new App() as never, {} as never);
	vi.mocked(plugin.loadData).mockResolvedValue(stored);
	return plugin;
}

describe("ManabiPlugin settings", () => {
	it("starts from the defaults when nothing is stored", async () => {
		const plugin = makePlugin(null);
		await plugin.loadSettings();
		expect(plugin.data).toEqual(defaultData());
	});

	it("keeps nested defaults next to stored partial data", async () => {
		const plugin = makePlugin({ schemaVersion: 1, settings: { romaji: { style: "macron" } } });
		await plugin.loadSettings();
		expect(plugin.settings.romaji).toEqual({ enabled: true, style: "macron", kanaAssist: false });
	});

	it("saves the whole migrated data", async () => {
		const plugin = makePlugin({ legacyKey: "default" });
		await plugin.loadSettings();
		await plugin.saveSettings();
		expect(plugin.saveData).toHaveBeenCalledWith(defaultData());
	});

	it("warns and never overwrites data from a newer schema version", async () => {
		const plugin = makePlugin({ schemaVersion: 2, settings: {} });
		await plugin.loadSettings();
		expect(Notice._instances.map((n) => n.message).join(" ")).toContain("newer version");
		expect(plugin.settings).toEqual(defaultData().settings);

		await plugin.saveSettings();
		expect(plugin.saveData).not.toHaveBeenCalled();
	});

	it("keeps the known stored values of newer data for a read-only view", async () => {
		const plugin = makePlugin({ schemaVersion: 2, settings: { tagRoot: "future", romaji: { style: "macron" } } });
		await plugin.loadSettings();
		expect(plugin.settings.tagRoot).toBe("future");
		expect(plugin.settings.romaji.style).toBe("macron");
		expect(plugin.data.settings).toBe(plugin.settings);
		expect(plugin.isReadOnly).toBe(true);
	});

	it("is not read-only for current data", async () => {
		const plugin = makePlugin(null);
		await plugin.loadSettings();
		expect(plugin.isReadOnly).toBe(false);
	});
});

describe("ManabiPlugin onload", () => {
	it("registers the settings tab without writing to the vault", async () => {
		const plugin = makePlugin(null);
		const app = plugin.app as unknown as App;

		await plugin.onload();

		expect(app.setting.pluginTabs).toHaveLength(1);
		expect(app.vault.writeLog).toEqual([]);
	});
});

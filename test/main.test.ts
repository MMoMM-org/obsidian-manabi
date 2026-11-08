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
		const plugin = makePlugin({ exampleSetting: "default" });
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
});

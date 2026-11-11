/** Plugin settings lifecycle: `data.json` goes through `migrate()`. */

import { describe, expect, it, onTestFinished, vi } from "vitest";
import { defaultData } from "../src/core/settings";
import type { TemplateStatus } from "../src/core/types";
import ManabiPlugin from "../src/main";
import { TemplateStore } from "../src/services/TemplateStore";
import { App, Notice, Plugin as MockPlugin, openSettingTab } from "./__mocks__/obsidian";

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

	it("reads no template while loading, although the tab's definitions are built for search", async () => {
		const plugin = makePlugin(null);
		const app = plugin.app as unknown as App;
		const status = vi.spyOn(TemplateStore.prototype, "status");
		onTestFinished(() => status.mockRestore());
		const read = vi.spyOn(app.vault, "read");

		await plugin.onload();

		expect(app.setting.pluginTabs[0]?.settingItems.length).toBeGreaterThan(0);
		expect(status).not.toHaveBeenCalled();
		expect(read).not.toHaveBeenCalled();
	});

	it("drops a template status load that is still running at unload", async () => {
		const plugin = makePlugin(null);
		const app = plugin.app as unknown as App;
		const finish: Array<(rows: TemplateStatus[]) => void> = [];
		const status = vi.spyOn(TemplateStore.prototype, "status").mockImplementation(() => new Promise((resolve) => finish.push(resolve)));
		onTestFinished(() => status.mockRestore());
		await plugin.onload();
		const tab = app.setting.pluginTabs[0];
		if (!tab) throw new Error("no settings tab");
		openSettingTab(tab);
		expect(finish).toHaveLength(1);
		const update = vi.spyOn(tab, "update");

		(plugin as unknown as MockPlugin)._runCleanup();
		for (const resolve of finish) resolve([]);
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(update).not.toHaveBeenCalled();
		expect(tab.containerEl.childElementCount).toBe(0);
	});

	it("wires Check for template updates to the template updates dialog, in the settings and the store", async () => {
		const plugin = makePlugin(null);
		await plugin.loadSettings();
		const deps = plugin.createSettingsTabDeps();
		const store = deps.templates as TemplateStore;
		expect(deps.onCheckUpdates).toBeTypeOf("function");
		expect(store.onCheckUpdates).toBe(deps.onCheckUpdates);
		const status = vi.spyOn(TemplateStore.prototype, "status").mockResolvedValue([]);
		onTestFinished(() => status.mockRestore());
		deps.onCheckUpdates?.();
		expect(document.querySelector(".modal-container .modal-title")?.textContent).toBe("Template updates");
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(document.querySelector(".modal-container")?.textContent).toContain("All templates are up to date.");
		document.body.empty();
	});
});

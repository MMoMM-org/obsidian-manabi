/**
 * Self-test of PluginSettingTab defaults and the declarative definitions
 * renderer in the mock (Obsidian >= 1.13 settings API, research §6.1).
 */

import { describe, expect, it } from "vitest";
import { App, Plugin, PluginSettingTab, openSettingTab } from "../__mocks__/obsidian";

class SettingsPlugin extends Plugin {
	settings: Record<string, unknown> = { flag: false, name: "a", level: "n5" };
}

class Tab extends PluginSettingTab {
	cleanups = 0;
	getSettingDefinitions(): unknown[] {
		return [
			{ name: "Flag", desc: "A toggle", control: { type: "toggle", key: "flag" } },
			{
				name: "Name",
				control: { type: "text", key: "name", validate: (v: string) => (v.length === 0 ? "Required" : undefined) },
				visible: () => this.getControlValue("flag") === true,
			},
			{
				type: "group",
				heading: "Study",
				items: [{ name: "Level", control: { type: "dropdown", key: "level", options: { n5: "N5", n4: "N4" } } }],
			},
			{
				name: "Custom",
				render: (setting: { settingEl: HTMLElement }) => {
					setting.settingEl.dataset["custom"] = "yes";
					return () => this.cleanups++;
				},
			},
		];
	}
}

function makeTab(): { tab: Tab; plugin: SettingsPlugin } {
	const plugin = new SettingsPlugin(new App());
	return { tab: new Tab(plugin.app, plugin), plugin };
}

function settingNamed(tab: PluginSettingTab, name: string): HTMLElement {
	const el = tab.containerEl.querySelector<HTMLElement>(`[data-setting-name="${name}"]`);
	if (!el) throw new Error(`no setting ${name}`);
	return el;
}

describe("PluginSettingTab defaults", () => {
	it("has no definitions and update stores them in settingItems", () => {
		const plugin = new SettingsPlugin(new App());
		const tab = new PluginSettingTab(plugin.app, plugin);

		tab.update();

		expect(tab.getSettingDefinitions()).toEqual([]);
		expect(tab.settingItems).toEqual([]);
		expect(() => tab.refreshDomState()).not.toThrow();
	});

	it("reads and persists control values through plugin.settings and saveData", async () => {
		const { tab, plugin } = makeTab();

		await tab.setControlValue("name", "b");

		expect(tab.getControlValue("name")).toBe("b");
		expect(plugin.saveData).toHaveBeenCalledWith(expect.objectContaining({ name: "b" }));
	});

	it("addSettingTab registers the tab and calls update", () => {
		const { tab, plugin } = makeTab();

		plugin.addSettingTab(tab);

		expect(plugin.app.setting.pluginTabs).toContain(tab);
		expect(tab.settingItems).toHaveLength(4);
	});
});

describe("openSettingTab renderer", () => {
	it("renders controls, groups and render items from the definitions", () => {
		const { tab } = makeTab();

		openSettingTab(tab);

		expect(tab.containerEl.querySelector(".setting-group-heading")?.textContent).toBe("Study");
		expect(settingNamed(tab, "Level").querySelector("select")?.value).toBe("n5");
		expect(settingNamed(tab, "Custom").dataset["custom"]).toBe("yes");
		expect(settingNamed(tab, "Flag").textContent).toContain("A toggle");
	});

	it("persists control changes through setControlValue", () => {
		const { tab, plugin } = makeTab();
		openSettingTab(tab);

		const select = settingNamed(tab, "Level").querySelector("select") as HTMLSelectElement;
		select.value = "n4";
		select.dispatchEvent(new Event("change"));

		expect(plugin.settings["level"]).toBe("n4");
	});

	it("refuses values that fail validate and shows the message", () => {
		const { tab, plugin } = makeTab();
		openSettingTab(tab);

		const input = settingNamed(tab, "Name").querySelector("input") as HTMLInputElement;
		input.value = "";
		input.dispatchEvent(new Event("input"));

		expect(plugin.settings["name"]).toBe("a");
		expect(settingNamed(tab, "Name").dataset["error"]).toBe("Required");
	});

	it("refreshDomState re-evaluates visible predicates in place", async () => {
		const { tab } = makeTab();
		openSettingTab(tab);
		expect(settingNamed(tab, "Name").hidden).toBe(true);

		await tab.setControlValue("flag", true);
		tab.refreshDomState();

		expect(settingNamed(tab, "Name").hidden).toBe(false);
	});

	it("hide empties the container and runs render cleanups", () => {
		const { tab } = makeTab();
		openSettingTab(tab);

		tab.hide();

		expect(tab.containerEl.childElementCount).toBe(0);
		expect(tab.cleanups).toBe(1);
	});
});

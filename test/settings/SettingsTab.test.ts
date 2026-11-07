/**
 * SettingsTab — declarative scaffold tab (Obsidian >= 1.13 settings API).
 * The full settings model arrives with plan task T5.6; this pins the
 * header-first layout and the persistence path of the scaffold setting.
 */

import type { SettingDefinitionItem, SettingGroup } from "obsidian";
import { describe, expect, it } from "vitest";
import type ManabiPlugin from "../../src/main";
import { App, Plugin, Setting, augmentEl } from "../__mocks__/obsidian";
import { SettingsTab } from "../../src/settings/SettingsTab";
import { DEFAULT_SETTINGS } from "../../src/types/index";

/** Mock plugin with ManabiPlugin's settings surface; main.ts uses baseUrl imports vitest cannot resolve. */
class FakeManabiPlugin extends Plugin {
	settings = { ...DEFAULT_SETTINGS };
	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

function makeTab(): { tab: SettingsTab; plugin: FakeManabiPlugin } {
	const plugin = new FakeManabiPlugin(new App());
	const tab = new SettingsTab(plugin.app as never, plugin as unknown as ManabiPlugin);
	return { tab, plugin };
}

function controlKeyOf(item: SettingDefinitionItem | undefined): string | undefined {
	return item && "control" in item ? item.control?.key : undefined;
}

describe("SettingsTab", () => {
	it("definitions start with the header render item", () => {
		const { tab } = makeTab();
		const [first] = tab.getSettingDefinitions();
		expect(first).toMatchObject({ name: "Manabi", searchable: false });
		if (!first || !("render" in first) || !first.render) throw new Error("expected a render item");

		const setting = new Setting(augmentEl(document.createElement("div")));
		const stale = document.createElement("span");
		stale.dataset["stale"] = "true";
		setting.settingEl.appendChild(stale);
		first.render(setting as unknown as import("obsidian").Setting, {} as SettingGroup);

		expect(setting.settingEl.classList.contains("mnb-settings-header")).toBe(true);
		expect(setting.settingEl.querySelector("[data-stale]")).toBeNull();
		expect(setting.settingEl.textContent).toContain("Documentation");
	});

	it("declares the example setting as a text control", () => {
		const { tab } = makeTab();
		const keys = tab.getSettingDefinitions().map(controlKeyOf);
		expect(keys).toContain("exampleSetting");
	});

	it("example setting persists via setControlValue", async () => {
		const { tab, plugin } = makeTab();

		await tab.setControlValue("exampleSetting", "konnichiwa");

		expect(plugin.settings.exampleSetting).toBe("konnichiwa");
		expect(tab.getControlValue("exampleSetting")).toBe("konnichiwa");
		expect(plugin.saveData).toHaveBeenCalledWith(
			expect.objectContaining({ exampleSetting: "konnichiwa" }),
		);
	});

	it("ignores unknown control keys", async () => {
		const { tab, plugin } = makeTab();

		await tab.setControlValue("notASetting", "x");

		expect(plugin.saveData).not.toHaveBeenCalled();
		expect(tab.getControlValue("notASetting")).toBeUndefined();
	});
});

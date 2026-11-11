/**
 * SettingsTab — declarative scaffold tab (Obsidian >= 1.13 settings API).
 * The full settings model arrives with plan task T5.6; this pins the
 * header-first layout and the persistence path of the tag root setting.
 */

import type { SettingDefinitionItem, SettingGroup } from "obsidian";
import { describe, expect, it } from "vitest";
import ManabiPlugin from "../../../src/main";
import { App, Setting, augmentEl } from "../../__mocks__/obsidian";
import { SettingsTab } from "../../../src/ui/settings/SettingsTab";

function makeTab(): { tab: SettingsTab; plugin: ManabiPlugin } {
	const plugin = new ManabiPlugin(new App() as never, {} as never);
	const tab = new SettingsTab(plugin.app, plugin);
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

	it("declares the tag root as a text control", () => {
		const { tab } = makeTab();
		const keys = tab.getSettingDefinitions().map(controlKeyOf);
		expect(keys).toContain("tagRoot");
	});

	it("tag root persists via setControlValue", async () => {
		const { tab, plugin } = makeTab();

		await tab.setControlValue("tagRoot", "nihongo");

		expect(plugin.settings.tagRoot).toBe("nihongo");
		expect(tab.getControlValue("tagRoot")).toBe("nihongo");
		expect(plugin.saveData).toHaveBeenCalledWith(
			expect.objectContaining({ settings: expect.objectContaining({ tagRoot: "nihongo" }) }),
		);
	});

	it.each([
		["an unknown key", "notASetting", "x"],
		["a non-string setting", "romaji", "x"],
		["a non-string value", "tagRoot", 5],
	])("ignores %s", async (_label, key, value) => {
		const { tab, plugin } = makeTab();
		const before = structuredClone(plugin.settings);

		await tab.setControlValue(key, value);

		expect(plugin.saveData).not.toHaveBeenCalled();
		expect(plugin.settings).toEqual(before);
	});

	it("reads no value for unknown control keys", () => {
		const { tab } = makeTab();
		expect(tab.getControlValue("notASetting")).toBeUndefined();
	});
});

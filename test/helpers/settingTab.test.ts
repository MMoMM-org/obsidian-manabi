/**
 * Self-test of PluginSettingTab defaults and the declarative definitions
 * renderer in the mock (Obsidian >= 1.13 settings API, research §6.1).
 */

import { describe, expect, it } from "vitest";
import { App, Plugin, PluginSettingTab, openSettingPage, openSettingTab, reorderSettingList } from "../__mocks__/obsidian";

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

class ListTab extends PluginSettingTab {
	entries = ["a", "b", "c"];
	added = 0;
	statusValue: "warning" | null = null;
	getSettingDefinitions(): unknown[] {
		return [
			{
				type: "list",
				heading: "Entries",
				emptyState: "Nothing yet",
				addItem: { name: "Add entry", action: () => this.added++ },
				onDelete: (index: number) => this.entries.splice(index, 1),
				onReorder: (from: number, to: number) => {
					const [moved] = this.entries.splice(from, 1);
					if (moved !== undefined) this.entries.splice(to, 0, moved);
				},
				items: this.entries.map((name) => ({ name })),
			},
			{
				type: "page",
				name: "More",
				displayValue: () => `${this.entries.length} entries`,
				status: () => this.statusValue,
				items: [{ name: "Inner", control: { type: "toggle", key: "flag" } }],
			},
		];
	}
}

function listTab(): ListTab {
	const plugin = new SettingsPlugin(new App());
	return new ListTab(plugin.app, plugin);
}

describe("openSettingTab renderer: lists and pages", () => {
	it("renders list items, the add affordance and delete buttons", () => {
		const tab = listTab();
		openSettingTab(tab);

		const add = tab.containerEl.querySelector<HTMLElement>(".setting-list-add");
		add?.click();
		const deletes = tab.containerEl.querySelectorAll<HTMLElement>(".setting-list-delete");
		deletes[1]?.click();

		expect(add?.getAttribute("aria-label")).toBe("Add entry");
		expect(tab.added).toBe(1);
		expect(deletes).toHaveLength(3);
		expect(tab.entries).toEqual(["a", "c"]);
	});

	it("shows the empty state of an empty list", () => {
		const tab = listTab();
		tab.entries = [];
		openSettingTab(tab);
		expect(tab.containerEl.querySelector(".setting-list-empty")?.textContent).toBe("Nothing yet");
	});

	it("reorders through the reorderSettingList hook", () => {
		const tab = listTab();
		openSettingTab(tab);
		reorderSettingList(tab, "Entries", 0, 2);
		expect(tab.entries).toEqual(["b", "c", "a"]);
	});

	it("update re-renders an open tab", () => {
		const tab = listTab();
		openSettingTab(tab);
		tab.entries.push("d");

		tab.update();

		expect(tab.containerEl.querySelectorAll(".setting-list-delete")).toHaveLength(4);
	});

	it("update does not render a closed tab", () => {
		const tab = listTab();
		tab.update();
		expect(tab.containerEl.childElementCount).toBe(0);
	});

	it("shows a page entry with its value and status and opens its items", () => {
		const tab = listTab();
		tab.statusValue = "warning";
		openSettingTab(tab);
		const entry = settingNamed(tab, "More");
		expect(entry.querySelector(".setting-page-value")?.textContent).toBe("3 entries");
		expect(entry.dataset["status"]).toBe("warning");

		openSettingPage(tab, "More");

		expect(tab.containerEl.querySelector('[data-setting-name="Inner"]')).not.toBeNull();
		expect(tab.containerEl.querySelector('[data-setting-name="More"]')).toBeNull();
	});

	it("update re-renders a page opened directly, as the settings modal shows it", () => {
		const tab = listTab();
		tab.update();
		openSettingPage(tab, "More");
		tab.containerEl.empty();

		tab.update();

		expect(tab.containerEl.querySelector('[data-setting-name="Inner"]')).not.toBeNull();
	});

	it("update keeps an open page open", () => {
		const tab = listTab();
		openSettingTab(tab);
		openSettingPage(tab, "More");
		tab.update();
		expect(tab.containerEl.querySelector('[data-setting-name="Inner"]')).not.toBeNull();
	});

	it("throws for an unknown page or list", () => {
		const tab = listTab();
		openSettingTab(tab);
		expect(() => openSettingPage(tab, "Nope")).toThrow("no page Nope");
		expect(() => reorderSettingList(tab, "Nope", 0, 1)).toThrow("no list Nope");
	});
});

describe("SettingRegistry", () => {
	it("records the settings window opening on a tab", () => {
		const app = new App();
		app.setting.open();
		app.setting.openTabById("virtual-linker");
		expect(app.setting._opened).toEqual({ open: true, tabId: "virtual-linker" });
	});
});

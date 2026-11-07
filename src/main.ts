// Plugin entry point: wires settings and (later) commands, views and code-block
// processors that replace the old Templater/Dataview/Meta Bind scripts.
import { Plugin } from "obsidian";
import { SettingsTab } from "./settings/SettingsTab";
import { DEFAULT_SETTINGS, type PluginSettings } from "./types/index";

export default class ManabiPlugin extends Plugin {
	settings: PluginSettings = DEFAULT_SETTINGS;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new SettingsTab(this.app, this));
	}

	async loadSettings(): Promise<void> {
		const stored = (await this.loadData()) as Partial<PluginSettings> | null;
		this.settings = { ...DEFAULT_SETTINGS, ...stored };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

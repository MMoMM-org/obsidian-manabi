import type ManabiPlugin from "../main";
import {
	type App,
	PluginSettingTab,
	type Setting,
	type SettingDefinitionItem,
} from "obsidian";
import type { PluginSettings } from "../types/index";

import { HeaderSection } from "./HeaderSection";

type SettingKey = keyof PluginSettings;

/**
 * Declarative settings tab (Obsidian >= 1.13). Scaffold only: the full
 * settings model replaces these definitions in plan task T5.6.
 */
export class SettingsTab extends PluginSettingTab {
	plugin: ManabiPlugin;
	private readonly header: HeaderSection;

	constructor(app: App, plugin: ManabiPlugin) {
		super(app, plugin);
		this.plugin = plugin;
		this.header = new HeaderSection({ plugin });
	}

	getSettingDefinitions(): SettingDefinitionItem<SettingKey>[] {
		return [
			{
				name: "Manabi",
				searchable: false,
				render: (setting) => this.renderHeader(setting),
			},
			{
				name: "Example setting",
				desc: "A placeholder setting to demonstrate the pattern.",
				control: {
					type: "text",
					key: "exampleSetting",
					placeholder: "Enter a value",
				},
			},
		];
	}

	getControlValue(key: string): unknown {
		return isSettingKey(this.plugin.settings, key)
			? this.plugin.settings[key]
			: undefined;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (!isSettingKey(this.plugin.settings, key) || typeof value !== "string") {
			return;
		}
		this.plugin.settings[key] = value;
		await this.plugin.saveSettings();
	}

	private renderHeader(setting: Setting): void {
		const { settingEl } = setting;
		settingEl.empty();
		settingEl.addClass("mnb-settings-header");
		this.header.render(settingEl);
	}
}

function isSettingKey(settings: PluginSettings, key: string): key is SettingKey {
	return Object.prototype.hasOwnProperty.call(settings, key);
}

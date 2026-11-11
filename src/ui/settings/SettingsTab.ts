import type ManabiPlugin from "../../main";
import {
	type App,
	PluginSettingTab,
	type Setting,
	type SettingDefinitionItem,
} from "obsidian";
import type { Settings } from "../../core/settings";

import { HeaderSection } from "./HeaderSection";

type TextSettingKey = { [K in keyof Settings]: string extends Settings[K] ? K : never }[keyof Settings];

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

	getSettingDefinitions(): SettingDefinitionItem<TextSettingKey>[] {
		return [
			{
				name: "Manabi",
				searchable: false,
				render: (setting) => this.renderHeader(setting),
			},
			{
				name: "Tag root",
				desc: "All Manabi tags start with this.",
				control: {
					type: "text",
					key: "tagRoot",
					placeholder: "manabi",
				},
			},
		];
	}

	getControlValue(key: string): unknown {
		return isTextSettingKey(this.plugin.settings, key)
			? this.plugin.settings[key]
			: undefined;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (!isTextSettingKey(this.plugin.settings, key) || typeof value !== "string") {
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

function isTextSettingKey(settings: Settings, key: string): key is TextSettingKey {
	return Object.prototype.hasOwnProperty.call(settings, key)
		&& typeof settings[key as keyof Settings] === "string";
}

// Plugin entry point: wires settings and (later) commands, views and code-block
// processors that replace the old Templater/Dataview/Meta Bind scripts.
import { Notice, Plugin } from "obsidian";
import { type ManabiData, type Settings, defaultData, migrate } from "./core/settings";
import { SettingsTab } from "./ui/settings/SettingsTab";

export default class ManabiPlugin extends Plugin {
	data: ManabiData = defaultData();
	/** Always `data.settings`. */
	settings: Settings = this.data.settings;
	/** Set when data.json comes from a newer schema: it is never overwritten. */
	private storedDataIsNewer = false;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new SettingsTab(this.app, this));
	}

	async loadSettings(): Promise<void> {
		const result = migrate(await this.loadData());
		this.storedDataIsNewer = result.newerVersion;
		this.data = result.newerVersion ? defaultData() : result.data;
		this.settings = this.data.settings;
		if (result.newerVersion) {
			new Notice("The stored data comes from a newer version of this plugin. Update the plugin; until then, settings changes are not saved.");
		}
	}

	async saveSettings(): Promise<void> {
		if (this.storedDataIsNewer) return;
		await this.saveData(this.data);
	}
}

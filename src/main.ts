// Plugin entry point: wires settings and (later) commands, views and code-block
// processors that replace the old Templater/Dataview/Meta Bind scripts.
import { Notice, Plugin, parseYaml, stringifyYaml } from "obsidian";
import { createPluginShim } from "./adapters/PluginShim";
import { createTranslateAdapter } from "./adapters/TranslateAdapter";
import { type ManabiData, type Settings, defaultData, migrate, readStoredSettings } from "./core/settings";
import { registry } from "./kinds/registry";
import { FolderRoles } from "./services/FolderRoles";
import { TemplateStore } from "./services/TemplateStore";
import { TemplateUpdateModal } from "./ui/modals/TemplateDiff";
import { SettingsTab, type SettingsTabDeps } from "./ui/settings/SettingsTab";

export default class ManabiPlugin extends Plugin {
	data: ManabiData = defaultData();
	/** Always `data.settings`. */
	settings: Settings = this.data.settings;
	/** Set when data.json comes from a newer schema: it is never overwritten. */
	private storedDataIsNewer = false;

	/** True while the stored data comes from a newer schema: settings are shown read-only and never saved. */
	get isReadOnly(): boolean {
		return this.storedDataIsNewer;
	}

	async onload(): Promise<void> {
		await this.loadSettings();
		const tab = new SettingsTab(this.app, this, this.createSettingsTabDeps());
		this.addSettingTab(tab);
		// Hidden on unload, so a template status load still running then cannot re-render the removed tab.
		this.register(() => tab.hide());
	}

	async loadSettings(): Promise<void> {
		const result = migrate(await this.loadData());
		this.storedDataIsNewer = result.newerVersion;
		this.data = result.newerVersion ? { ...defaultData(), settings: readStoredSettings(storedSettingsOf(result.data)) } : result.data;
		this.settings = this.data.settings;
		if (result.newerVersion) {
			new Notice("The stored data comes from a newer version of this plugin. Update the plugin; until then, settings changes are not saved.");
		}
	}

	async saveSettings(): Promise<void> {
		if (this.storedDataIsNewer) return;
		await this.saveData(this.data);
	}

	/** The services the settings tab uses; constructing them writes nothing (T7.1 shares them with the other surfaces). */
	createSettingsTabDeps(): SettingsTabDeps {
		const shim = createPluginShim(this.app);
		const folders = new FolderRoles(this.app, () => this.settings);
		const templates = new TemplateStore({
			app: this.app,
			folders,
			kinds: registry,
			settings: () => this.settings,
			manifest: () => this.data.templates,
			save: () => this.saveSettings(),
			pluginVersion: this.manifest.version,
			yaml: { parse: (text) => parseYaml(text) as unknown, stringify: (value) => stringifyYaml(value) },
		});
		// The settings button and the once-per-version notice open the same dialog (AC-16.1, AC-16.3).
		const onCheckUpdates = (): void => new TemplateUpdateModal(this.app, { templates }).open();
		templates.onCheckUpdates = onCheckUpdates;
		return { shim, translate: createTranslateAdapter(shim), folders, templates, readOnly: () => this.isReadOnly, onCheckUpdates };
	}
}

function storedSettingsOf(data: unknown): unknown {
	return typeof data === "object" && data !== null ? (data as { settings?: unknown }).settings : undefined;
}

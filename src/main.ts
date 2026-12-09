// Plugin entry point: lifecycle glue only. The service graph is built in
// composition.ts; here it is added, registered and told about settings changes.
import { Notice, Plugin } from "obsidian";
import { createBaseServices, createServices, type BaseServices, type CompositionHost, type ManabiServices } from "./composition";
import { type ManabiData, type Settings, defaultData, migrate, readStoredSettings } from "./core/settings";
import { registerLivePreviewLinker } from "./services/linker-cm6";
import { registerSyntaxNodeDump } from "./services/linker-dev";
import { registerReadingLinker } from "./services/linker-reading";
import { TARGETS_HOVER_DISPLAY, TARGETS_HOVER_SOURCE, TargetController, registerTargetCommand } from "./services/linker-targets";
import { registerCommands, registerMenus, registerRibbon, type RibbonHandle } from "./ui/commands";
import { FORM_VIEW_TYPE, FormView } from "./ui/forms/FormView";
import { SettingsTab, type SettingsTabDeps } from "./ui/settings/SettingsTab";
import { SIDE_PANEL_VIEW_TYPE, SidePanelView } from "./ui/SidePanelView";
import { registerCodeBlocks } from "./ui/views/registry";

export default class ManabiPlugin extends Plugin {
	data: ManabiData = defaultData();
	/** Always `data.settings`. */
	settings: Settings = this.data.settings;
	/** The service graph while loaded; null before onload and after unload. */
	services: ManabiServices | null = null;
	/** Routes the events of ambiguous automatic links while loaded; null before onload and after unload. */
	targets: TargetController | null = null;
	private ribbon: RibbonHandle | null = null;
	/** Set when data.json comes from a newer schema: it is never overwritten. */
	private storedDataIsNewer = false;

	/** True while the stored data comes from a newer schema: settings are shown read-only and never saved. */
	get isReadOnly(): boolean {
		return this.storedDataIsNewer;
	}

	async onload(): Promise<void> {
		await this.loadSettings();
		const base = createBaseServices(this.compositionHost());
		const tab = new SettingsTab(this.app, this, this.createSettingsTabDeps(base));
		this.addSettingTab(tab);
		// Hidden on unload, so a template status load still running then cannot re-render the removed tab.
		this.register(() => tab.hide());

		const services = createServices(this.compositionHost(), base);
		this.services = services;
		this.register(() => {
			this.services = null;
			this.targets = null;
			this.ribbon = null;
		});
		// The index waits for layout-ready itself; unload stops its build and the linker's rebuild.
		this.addChild(services.index);
		this.addChild(services.linker);

		this.registerView(FORM_VIEW_TYPE, (leaf) => new FormView(leaf, services.forms));
		this.registerView(SIDE_PANEL_VIEW_TYPE, (leaf) => new SidePanelView(leaf, services.sidePanel));
		registerCodeBlocks(this, services.views);
		registerCommands(this, services.commands);
		registerMenus(this, services.commands);
		this.ribbon = registerRibbon(this, services.commands);
		const targets = this.addChild(new TargetController());
		this.targets = targets;
		this.registerHoverLinkSource(TARGETS_HOVER_SOURCE, { display: TARGETS_HOVER_DISPLAY, defaultMod: false });
		this.register(services.linker.onChange(() => targets.hideStrip()));
		registerTargetCommand(this, services.linker, targets);
		registerLivePreviewLinker(this, services.linker, { targets });
		registerReadingLinker(this, services.linker, { targets });
		if (__MANABI_DEV__) registerSyntaxNodeDump(this);

		this.app.workspace.onLayoutReady(() => this.checkFirstRun());
	}

	/** `onUserEnable` may not fire for Sync-enabled plugins, so onLayoutReady checks too; the check is idempotent. */
	onUserEnable(): void {
		this.checkFirstRun();
	}

	async onExternalSettingsChange(): Promise<void> {
		if (this.services === null) return;
		await this.loadSettings();
		this.afterSettingsChange(true);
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
		this.afterSettingsChange(false);
	}

	/** The services the settings tab uses; constructing them writes nothing. onload passes the ones it shares with the other surfaces. */
	createSettingsTabDeps(base: BaseServices = createBaseServices(this.compositionHost())): SettingsTabDeps {
		const { shim, translate, folders, templates, onCheckUpdates } = base;
		return { shim, translate, folders, templates, readOnly: () => this.isReadOnly, onCheckUpdates };
	}

	private compositionHost(): CompositionHost {
		return {
			app: this.app,
			pluginVersion: this.manifest.version,
			settings: () => this.settings,
			data: () => this.data,
			save: () => this.saveSettings(),
			readOnly: () => this.isReadOnly,
		};
	}

	/** Data from a newer schema is never set up from here: its state is unknown and nothing would be saved. */
	private checkFirstRun(): void {
		if (this.services === null || this.isReadOnly) return;
		void this.services.checkFirstRun();
	}

	private afterSettingsChange(external: boolean): void {
		this.ribbon?.sync();
		this.services?.settingsChanged(external);
	}
}

function storedSettingsOf(data: unknown): unknown {
	return typeof data === "object" && data !== null ? (data as { settings?: unknown }).settings : undefined;
}

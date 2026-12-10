/**
 * What the settings definitions builders share: the app, the live settings,
 * the injected services and the tab's save / refresh. Plus the small DOM
 * helpers the render items use (banners, external links, help lines).
 */

import type { App, SettingDefinition, SettingDefinitionItem } from "obsidian";
import type { PluginShim } from "../../adapters/PluginShim";
import type { Settings } from "../../core/settings";
import type { TranslateAdapter } from "../../core/types";
import type { FolderRoles } from "../../services/FolderRoles";
import type { TemplateStore } from "../../services/TemplateStore";

/** The services the settings tab uses; built by the plugin (main.ts). */
export interface SettingsTabDeps {
	shim: PluginShim;
	translate: Pick<TranslateAdapter, "isAvailable">;
	folders: Pick<FolderRoles, "renameOffer" | "renameFolder" | "findEntry">;
	templates: Pick<TemplateStore, "status" | "restore" | "validateAll">;
	/** True while the stored data comes from a newer schema: everything is shown read-only. */
	readOnly: () => boolean;
	/** Opens the template update dialog (T5.2); the button is hidden without it. */
	onCheckUpdates?: () => void;
}

export interface SettingsContext {
	app: App;
	deps: SettingsTabDeps;
	/** The live settings object (`plugin.settings`). */
	settings(): Settings;
	/** Persists the settings (a no-op for read-only data). */
	save(): Promise<void>;
	/** Re-evaluates the definitions (`tab.update()`). */
	refresh(): void;
	/** Re-applies the `visible` / `disabled` predicates in place (`tab.refreshDomState()`; no re-render, focus stays). */
	refreshDomState(): void;
	/** Drops the cached template status (template folder changed, template restored). */
	invalidateTemplates(): void;
	/** Runs `listener` with each saved value of `key` until the definitions are rebuilt (no re-render, focus stays). */
	onValueChange(key: string, listener: (value: unknown) => void): void;
	/** Saves `key` the way a declarative control does (read-only guard, stored-data checks, listeners); for controls built in render items. */
	setControlValue(key: string, value: unknown): Promise<void>;
}

/** A top-level definition item. */
export type Item = SettingDefinitionItem;
/** A row inside a group or list. */
export type Row = SettingDefinition;

/** "Applies to new notes" hint of the language and translation settings (AC-17.2). */
export const NEW_NOTES_HINT = "Applies to new notes; existing notes are not changed.";
/** Settings the index reads once at load (decision 2026-11-11). */
export const RELOAD_HINT = "Takes effect after you reload Manabi or restart Obsidian.";

/** A link that opens outside Obsidian. */
export function externalLink(parent: HTMLElement | DocumentFragment, text: string, href: string): HTMLAnchorElement {
	return parent.createEl("a", { text, href, cls: "external-link", attr: { target: "_blank", rel: "noopener" } });
}

/** A full-width notice row in place of a setting row. */
export function bannerItem(name: string, kind: "info" | "warn", visible: () => boolean, fill: (el: HTMLElement) => void): Row {
	return {
		name,
		searchable: false,
		visible,
		render: (setting) => {
			const el = setting.settingEl;
			el.empty();
			el.addClass("mnb-settings-banner", `mnb-settings-banner-${kind}`);
			fill(el);
		},
	};
}

/** A muted help line below the rows of a group. */
export function helpItem(name: string, fill: (el: HTMLElement) => void): Row {
	return {
		name,
		searchable: false,
		render: (setting) => {
			const el = setting.settingEl;
			el.empty();
			el.addClass("mnb-settings-help");
			fill(el);
		},
	};
}

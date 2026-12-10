/**
 * Declarative settings tab (SDD ADR-10, mockup v4.2 "Settings"): every setting
 * through `getSettingDefinitions()` (searchable), the header as the first
 * render item, dotted keys (`romaji.style`) through the overridden
 * `getControlValue` / `setControlValue`. Data from a newer schema is shown
 * read-only with its stored values. The template status is read only from
 * render callbacks (the tab is shown); a load still running when the tab is
 * hidden is dropped.
 */

import { PluginSettingTab, type App, type Setting, type SettingDefinitionList } from "obsidian";
import type ManabiPlugin from "../../main";
import { PLUGIN_ICON } from "../pluginIcon";
import { HeaderSection } from "./HeaderSection";
import { bannerItem, type Item, type SettingsContext, type SettingsTabDeps } from "./context";
import { displayItems, validateIcon } from "./definitions/display";
import { effectiveFollowSr, flashcardItems } from "./definitions/flashcards";
import { folderItems } from "./definitions/folders";
import { languageItems } from "./definitions/languages";
import { effectiveLinking, linkingItems } from "./definitions/linking";
import { noteItems, parsePrefixes } from "./definitions/notes";
import { reviewItems } from "./definitions/reviews";
import { romajiItems } from "./definitions/romaji";
import { TemplateStatusCache, templateItems } from "./definitions/templates";
import { readSetting, writeSetting } from "./settingPath";

export type { SettingsTabDeps } from "./context";

/** Keys whose change alters other rows (descriptions, banners, disabled state). */
const RESTRUCTURING_KEYS: ReadonlySet<string> = new Set(["linker.enabled", "linker.wordTypes.enabled", "flashcards.followSr", "reviews.enabled"]);
const TRANSLATE_KEYS: ReadonlySet<string> = new Set(["translate.english", "translate.native"]);
const ICON_KEYS: ReadonlySet<string> = new Set(["icons.ja", "icons.romaji", "icons.english", "icons.native"]);

export class SettingsTab extends PluginSettingTab {
	plugin: ManabiPlugin;
	private readonly header: HeaderSection;
	private readonly ctx: SettingsContext;
	private readonly templates: TemplateStatusCache;
	private listeners = new Map<string, Array<(value: unknown) => void>>();

	constructor(app: App, plugin: ManabiPlugin, deps: SettingsTabDeps) {
		super(app, plugin);
		this.plugin = plugin;
		this.icon = PLUGIN_ICON;
		this.header = new HeaderSection({ plugin });
		this.ctx = {
			app,
			deps,
			settings: () => this.plugin.settings,
			save: () => this.plugin.saveSettings(),
			refresh: () => this.update(),
			refreshDomState: () => this.refreshDomState(),
			invalidateTemplates: () => this.templates.invalidate(),
			onValueChange: (key, listener) => this.listeners.set(key, [...(this.listeners.get(key) ?? []), listener]),
			setControlValue: (key, value) => this.setControlValue(key, value),
		};
		this.templates = new TemplateStatusCache(() => this.ctx);
	}

	getSettingDefinitions(): Item[] {
		this.listeners = new Map();
		const ctx = this.ctx;
		const items: Item[] = [
			{ name: "Manabi", searchable: false, render: (setting) => this.renderHeader(setting) },
			readOnlyBanner(ctx),
			...languageItems(ctx),
			...romajiItems(),
			...linkingItems(ctx),
			...flashcardItems(ctx),
			...reviewItems(ctx),
			...noteItems(),
			...displayItems(ctx),
			...folderItems(ctx),
			...templateItems(ctx, this.templates),
		];
		return ctx.deps.readOnly() ? items.map(asReadOnly) : items;
	}

	getControlValue(key: string): unknown {
		const settings = this.plugin.settings;
		if (key === "linker.enabled") return effectiveLinking(this.ctx);
		if (key === "flashcards.followSr") return effectiveFollowSr(this.ctx);
		if (key === "copyBookProperties") return settings.copyBookProperties.join(", ");
		// Shown off while Translate is missing; the stored choice is kept.
		if (TRANSLATE_KEYS.has(key) && !this.ctx.deps.translate.isAvailable()) return false;
		return readSetting(settings, key);
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (this.ctx.deps.readOnly()) return;
		const stored = toStored(key, value);
		if (ICON_KEYS.has(key) && typeof value === "string" && validateIcon(value) !== undefined) return;
		if (!writeSetting(this.plugin.settings, key, stored)) return;
		await this.plugin.saveSettings();
		for (const listener of this.listeners.get(key) ?? []) listener(stored);
		if (RESTRUCTURING_KEYS.has(key)) this.update();
	}

	hide(): void {
		super.hide();
		this.templates.invalidate();
	}

	private renderHeader(setting: Setting): void {
		// The header renders when the tab is shown: the template status for the Templates entry is read then.
		this.templates.ensure();
		const { settingEl } = setting;
		settingEl.empty();
		settingEl.addClass("mnb-settings-header");
		this.header.render(settingEl);
	}
}

/** Text controls whose stored form differs from the typed text. */
function toStored(key: string, value: unknown): unknown {
	if (typeof value !== "string") return value;
	if (key === "copyBookProperties") return parsePrefixes(value);
	if (ICON_KEYS.has(key)) return value.trim();
	return value;
}

function readOnlyBanner(ctx: SettingsContext): Item {
	return bannerItem("Read-only settings", "warn", () => ctx.deps.readOnly(), (el) => {
		el.createEl("p", {
			text: "These settings come from a newer version of this plugin. Update the plugin to change them; until then they are shown read-only and nothing is saved.",
		});
	});
}

/** Every control and action disabled; groups, lists and pages keep their items, also disabled; lists lose add, delete and reorder. */
function asReadOnly(item: Item): Item {
	if ("type" in item && item.type !== undefined) {
		// SettingDefinitionGroup also admits type "list", so the check does not narrow.
		const shown = item.type === "list" ? withoutMutations(item as SettingDefinitionList) : item;
		return shown.items ? ({ ...shown, items: shown.items.map(asReadOnly) } as Item) : shown;
	}
	if ("control" in item && item.control) return { ...item, control: { ...item.control, disabled: true } };
	if ("action" in item && item.action) return { ...item, disabled: true };
	return item;
}

function withoutMutations(list: SettingDefinitionList): SettingDefinitionList {
	const { onReorder: _reorder, onDelete: _delete, addItem: _add, ...rest } = list;
	return rest;
}

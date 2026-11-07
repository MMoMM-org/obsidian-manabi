/**
 * PluginSettingTab (Obsidian >= 1.13 declarative API) and `openSettingTab`,
 * a renderer that does what the settings modal does with the definitions:
 * groups, render/action/control items, `visible` / `disabled` predicates
 * (re-applied by `refreshDomState`), `validate`, and render cleanups on hide.
 *
 * Defaults: `getSettingDefinitions()` is empty; `getControlValue` /
 * `setControlValue` use `plugin.settings` and persist via `plugin.saveData`.
 */

import { makeObsidianEl } from "./dom";
import { Setting, SettingGroup } from "./ui";

type Predicate = boolean | (() => boolean);

interface ControlDef {
	type: string;
	key: string;
	defaultValue?: unknown;
	options?: Record<string, string>;
	placeholder?: string;
	validate?: (value: never) => string | void | Promise<string | void>;
	disabled?: Predicate;
}

interface ItemDef {
	type?: "group" | "list" | "page";
	name?: string;
	desc?: string | DocumentFragment;
	heading?: string;
	cls?: string;
	visible?: Predicate;
	disabled?: Predicate;
	displayValue?: string | (() => string);
	items?: ItemDef[];
	control?: ControlDef;
	action?: (el: HTMLElement, index: number) => void;
	render?: (setting: Setting, group: SettingGroup) => void | (() => void);
}

interface Rendered {
	el: HTMLElement;
	visible?: Predicate;
	disabled?: Predicate;
	setting?: Setting;
}

interface SettingsOwner {
	saveData(data: unknown): Promise<void>;
}

function evaluate(predicate: Predicate | undefined, fallback: boolean): boolean {
	if (predicate === undefined) return fallback;
	return typeof predicate === "function" ? predicate() : predicate;
}

export class PluginSettingTab {
	app: unknown;
	plugin: SettingsOwner;
	icon = "settings";
	containerEl = makeObsidianEl("div");
	settingItems: unknown[] = [];
	private _rendered: Rendered[] = [];
	private _cleanups: Array<() => void> = [];

	constructor(app: unknown, plugin: SettingsOwner) {
		this.app = app;
		this.plugin = plugin;
	}

	getSettingDefinitions(): unknown[] {
		return [];
	}

	update(): void {
		this.settingItems = this.getSettingDefinitions();
	}

	refreshDomState(): void {
		for (const r of this._rendered) {
			r.el.hidden = !evaluate(r.visible, true);
			if (r.setting && r.disabled !== undefined) r.setting.setDisabled(evaluate(r.disabled, false));
		}
	}

	getControlValue(key: string): unknown {
		return this._settings()[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		this._settings()[key] = value;
		await this.plugin.saveData(this._settings());
	}

	/** Legacy imperative rendering; only used when there are no definitions. */
	display(): void {}

	hide(): void {
		const cleanups = this._cleanups;
		this._cleanups = [];
		for (const cleanup of cleanups) cleanup();
		this._rendered = [];
		this.containerEl.empty();
	}

	/** Internal: used by openSettingTab. */
	_renderDefinitions(): void {
		const items = this.settingItems as ItemDef[];
		items.forEach((item, index) => this._renderItem(item, this.containerEl, null, index));
		this.refreshDomState();
	}

	private _settings(): Record<string, unknown> {
		return ((this.plugin as unknown as { settings?: Record<string, unknown> }).settings ??= {});
	}

	private _renderItem(item: ItemDef, parent: HTMLElement, group: SettingGroup | null, index: number): void {
		if (item.type === "group" || item.type === "list") {
			const g = new SettingGroup(parent);
			if (item.heading) g.setHeading(item.heading);
			if (item.cls) g.addClass(item.cls);
			this._rendered.push({ el: g.groupEl, visible: item.visible });
			(item.items ?? []).forEach((child, i) => this._renderItem(child, g.listEl, g, i));
			return;
		}
		const setting = new Setting(parent);
		if (item.name) setting.setName(item.name);
		if (item.desc) setting.setDesc(item.desc);
		const rendered: Rendered = { el: setting.settingEl, visible: item.visible, setting };
		this._rendered.push(rendered);

		if (item.type === "page") {
			const display = typeof item.displayValue === "function" ? item.displayValue() : item.displayValue;
			setting.settingEl.dataset["page"] = "true";
			if (display) setting.controlEl.createSpan({ cls: "setting-page-value", text: display });
		} else if (item.render) {
			const cleanup = item.render(setting, group ?? new SettingGroup(makeObsidianEl("div")));
			if (typeof cleanup === "function") this._cleanups.push(cleanup);
		} else if (item.action) {
			const action = item.action;
			rendered.disabled = item.disabled;
			setting.settingEl.addEventListener("click", () => {
				if (!evaluate(item.disabled, false)) action(setting.settingEl, index);
			});
		} else if (item.control) {
			rendered.disabled = item.control.disabled;
			this._renderControl(setting, item.control);
		}
	}

	private _renderControl(setting: Setting, control: ControlDef): void {
		const current = this.getControlValue(control.key) ?? control.defaultValue;
		const commit = (value: unknown): void => this._commit(setting, control, value);
		switch (control.type) {
			case "toggle":
				setting.addToggle((t) => t.setValue(Boolean(current)).onChange(commit));
				break;
			case "dropdown":
				setting.addDropdown((d) => d.addOptions(control.options ?? {}).setValue(String(current ?? "")).onChange(commit));
				break;
			case "textarea":
				setting.addTextArea((t) => t.setValue(String(current ?? "")).setPlaceholder(control.placeholder ?? "").onChange(commit));
				break;
			case "number":
			case "slider":
				setting.addText((t) => {
					t.inputEl.type = "number";
					t.setValue(current === undefined ? "" : String(current)).onChange((v) => commit(Number(v)));
				});
				break;
			default:
				setting.addText((t) => t.setValue(String(current ?? "")).setPlaceholder(control.placeholder ?? "").onChange(commit));
		}
	}

	private _commit(setting: Setting, control: ControlDef, value: unknown): void {
		const apply = (error: string | void): void => {
			if (typeof error === "string" && error !== "") {
				setting.settingEl.dataset["error"] = error;
				return;
			}
			delete setting.settingEl.dataset["error"];
			void this.setControlValue(control.key, value);
		};
		const result = control.validate?.(value as never);
		if (result instanceof Promise) void result.then(apply);
		else apply(result);
	}
}

/** Open a tab the way the settings modal does: update, then render. */
export function openSettingTab(tab: PluginSettingTab): void {
	tab.hide();
	tab.update();
	if (tab.settingItems.length > 0) tab._renderDefinitions();
	else tab.display();
}

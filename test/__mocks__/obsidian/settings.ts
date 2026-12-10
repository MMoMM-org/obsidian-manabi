/**
 * PluginSettingTab (Obsidian >= 1.13 declarative API) and `openSettingTab`,
 * a renderer that does what the settings modal does with the definitions:
 * groups, render/action/control items, `visible` / `disabled` predicates
 * (re-applied by `refreshDomState`), `validate`, and render cleanups on hide.
 *
 * Lists render `emptyState`, an add affordance (`.setting-list-add`) and a
 * delete button per item (`.setting-list-delete`), a drag handle per item
 * (`.setting-list-drag`) when `onReorder` is set; `reorderSettingList` stands
 * in for drag-to-reorder. Pages show `displayValue` and `status`; clicking the
 * entry or `openSettingPage(tab, name)` renders the page's items, and the tab
 * counts as open (the modal shows a page only inside its tab). `update()`
 * re-renders an open tab (or open page), as the settings modal does; render
 * callbacks run only then, never in `update()` alone (search indexing). Rows
 * are rendered into a detached element and attached after all render calls,
 * so a render callback never sees its row in the document.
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
	emptyState?: string;
	addItem?: { name: string; action: (el: HTMLElement) => void };
	onDelete?: (index: number) => void;
	onReorder?: (from: number, to: number) => void;
	status?: "warning" | null | (() => "warning" | null);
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
	private _open = false;
	private _page: string | null = null;

	constructor(app: unknown, plugin: SettingsOwner) {
		this.app = app;
		this.plugin = plugin;
	}

	getSettingDefinitions(): unknown[] {
		return [];
	}

	update(): void {
		this.settingItems = this.getSettingDefinitions();
		if (this._open) this._show(this._page);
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
		this._clear();
		this._open = false;
		this._page = null;
	}

	/** Internal: used by openSettingTab. */
	_renderDefinitions(): void {
		this._open = true;
		this._show(null);
	}

	/** Internal: used by openSettingPage. */
	_openPage(name: string): void {
		if (!findItem(this.settingItems as ItemDef[], (i) => i.type === "page" && i.name === name)) throw new Error(`no page ${name}`);
		this._open = true;
		this._show(name);
	}

	/** Internal: used by reorderSettingList. */
	_reorder(heading: string, from: number, to: number): void {
		const list = findItem(this.settingItems as ItemDef[], (i) => i.type === "list" && i.heading === heading);
		if (!list?.onReorder) throw new Error(`no list ${heading}`);
		list.onReorder(from, to);
	}

	private _clear(): void {
		const cleanups = this._cleanups;
		this._cleanups = [];
		for (const cleanup of cleanups) cleanup();
		this._rendered = [];
		this.containerEl.empty();
	}

	private _show(page: string | null): void {
		this._clear();
		this._page = page;
		const root = this.settingItems as ItemDef[];
		const items = page === null ? root : (findItem(root, (i) => i.type === "page" && i.name === page)?.items ?? []);
		// As in Obsidian, rows are rendered detached and attached once every render call has run.
		const detached = makeObsidianEl("div");
		items.forEach((item, index) => this._renderItem(item, detached, null, index));
		this.containerEl.append(...Array.from(detached.childNodes));
		this.refreshDomState();
	}

	private _settings(): Record<string, unknown> {
		return ((this.plugin as unknown as { settings?: Record<string, unknown> }).settings ??= {});
	}

	private _renderItem(item: ItemDef, parent: HTMLElement, group: SettingGroup | null, index: number): void {
		if (item.type === "group" || item.type === "list") {
			this._renderGroup(item, parent);
			return;
		}
		const setting = new Setting(parent);
		if (item.name) setting.setName(item.name);
		if (item.desc) setting.setDesc(item.desc);
		const rendered: Rendered = { el: setting.settingEl, visible: item.visible, setting };
		this._rendered.push(rendered);

		if (item.type === "page") {
			this._renderPageEntry(item, setting);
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

	private _renderGroup(item: ItemDef, parent: HTMLElement): void {
		const g = new SettingGroup(parent);
		if (item.heading) g.setHeading(item.heading);
		if (item.cls) g.addClass(item.cls);
		this._rendered.push({ el: g.groupEl, visible: item.visible });
		const children = item.items ?? [];
		children.forEach((child, i) => this._renderItem(child, g.listEl, g, i));
		if (item.type !== "list") return;
		if (children.length === 0 && item.emptyState) g.listEl.createDiv({ cls: "setting-list-empty", text: item.emptyState });
		if (item.addItem) {
			const { name, action } = item.addItem;
			const add = g.headingEl.createEl("button", { cls: "setting-list-add", attr: { "aria-label": name } });
			add.addEventListener("click", () => action(add));
		}
		if (item.onReorder) this._addDragHandles(g.listEl);
		const onDelete = item.onDelete;
		if (onDelete) this._addDeleteButtons(g.listEl, onDelete);
	}

	private _addDragHandles(listEl: HTMLElement): void {
		for (const row of Array.from(listEl.children)) {
			if (row instanceof HTMLElement && row.classList.contains("setting-item")) row.createDiv({ cls: "setting-list-drag", attr: { "aria-label": "Drag to reorder" } });
		}
	}

	private _addDeleteButtons(listEl: HTMLElement, onDelete: (index: number) => void): void {
		Array.from(listEl.children).forEach((row, index) => {
			if (!(row instanceof HTMLElement) || !row.classList.contains("setting-item")) return;
			const button = row.createEl("button", { cls: "setting-list-delete", attr: { "aria-label": "Delete" } });
			button.addEventListener("click", () => onDelete(index));
		});
	}

	private _renderPageEntry(item: ItemDef, setting: Setting): void {
		const display = typeof item.displayValue === "function" ? item.displayValue() : item.displayValue;
		const status = typeof item.status === "function" ? item.status() : item.status;
		setting.settingEl.dataset["page"] = "true";
		if (status) setting.settingEl.dataset["status"] = status;
		if (display) setting.controlEl.createSpan({ cls: "setting-page-value", text: display });
		const name = item.name;
		if (name && item.items) setting.settingEl.addEventListener("click", () => this._openPage(name));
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

function findItem(items: readonly ItemDef[], match: (item: ItemDef) => boolean): ItemDef | undefined {
	for (const item of items) {
		if (match(item)) return item;
		const inner = findItem(item.items ?? [], match);
		if (inner) return inner;
	}
	return undefined;
}

/** Navigate to a page item (declared anywhere in the definitions) by name. */
export function openSettingPage(tab: PluginSettingTab, name: string): void {
	tab._openPage(name);
}

/** Stand-in for drag-to-reorder in the list with this heading. */
export function reorderSettingList(tab: PluginSettingTab, heading: string, from: number, to: number): void {
	tab._reorder(heading, from, to);
}

/** Open a tab the way the settings modal does: update, then render. */
export function openSettingTab(tab: PluginSettingTab): void {
	tab.hide();
	tab.update();
	if (tab.settingItems.length > 0) tab._renderDefinitions();
	else tab.display();
}

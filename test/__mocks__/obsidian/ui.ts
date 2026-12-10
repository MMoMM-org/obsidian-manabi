/**
 * Setting + UI primitives, modals, notices and menus. Components attach real
 * DOM nodes and fire real events, so tests dispatch clicks/inputs against
 * `inputEl` / `toggleEl` / `buttonEl` / `selectEl` / `extraSettingsEl`.
 * Setting and the legacy components keep `vi.fn` wrappers so calls can be
 * asserted.
 */

import { vi } from "vitest";
import { Component } from "./component";
import { makeObsidianEl } from "./dom";
import { Scope } from "./misc";

interface Disableable {
	setDisabled(disabled: boolean): unknown;
}

// --- UI primitives ---

export class TextComponent implements Disableable {
	inputEl: HTMLInputElement;
	disabled = false;
	_onChange?: (value: string) => void;

	constructor(containerEl?: HTMLElement) {
		this.inputEl = document.createElement("input");
		this.inputEl.type = "text";
		containerEl?.appendChild(this.inputEl);
	}

	getValue(): string {
		return this.inputEl.value;
	}
	setValue = vi.fn((v: string) => {
		this.inputEl.value = v;
		return this;
	});
	setPlaceholder = vi.fn((p: string) => {
		this.inputEl.placeholder = p;
		return this;
	});
	onChange = vi.fn((cb: (value: string) => void) => {
		this._onChange = cb;
		this.inputEl.addEventListener("input", () => cb(this.inputEl.value));
		return this;
	});
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		this.inputEl.disabled = disabled;
		return this;
	}
}

export class TextAreaComponent implements Disableable {
	inputEl: HTMLTextAreaElement;
	disabled = false;

	constructor(containerEl?: HTMLElement) {
		this.inputEl = document.createElement("textarea");
		containerEl?.appendChild(this.inputEl);
	}

	getValue(): string {
		return this.inputEl.value;
	}
	setValue(v: string): this {
		this.inputEl.value = v;
		return this;
	}
	setPlaceholder(p: string): this {
		this.inputEl.placeholder = p;
		return this;
	}
	onChange(cb: (value: string) => void): this {
		this.inputEl.addEventListener("input", () => cb(this.inputEl.value));
		return this;
	}
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		this.inputEl.disabled = disabled;
		return this;
	}
}

export class SearchComponent extends TextComponent {
	constructor(containerEl?: HTMLElement) {
		super(containerEl);
		this.inputEl.type = "search";
	}
}

export class ToggleComponent implements Disableable {
	toggleEl: HTMLElement;
	disabled = false;
	_value = false;
	_onChange?: (value: boolean) => void;

	constructor(containerEl?: HTMLElement) {
		this.toggleEl = document.createElement("div");
		this.toggleEl.setAttribute("role", "switch");
		this.toggleEl.addEventListener("click", () => {
			if (this.disabled) return;
			this._value = !this._value;
			this.toggleEl.setAttribute("aria-checked", String(this._value));
			this._onChange?.(this._value);
		});
		containerEl?.appendChild(this.toggleEl);
	}

	getValue(): boolean {
		return this._value;
	}
	setValue = vi.fn((v: boolean) => {
		this._value = v;
		this.toggleEl.setAttribute("aria-checked", String(v));
		return this;
	});
	onChange = vi.fn((cb: (value: boolean) => void) => {
		this._onChange = cb;
		return this;
	});
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		this.toggleEl.toggleAttribute("aria-disabled", disabled);
		return this;
	}
}

export class ButtonComponent implements Disableable {
	buttonEl: HTMLButtonElement;
	disabled = false;
	_onClick?: (evt: MouseEvent) => void;

	constructor(containerEl?: HTMLElement) {
		this.buttonEl = document.createElement("button");
		this.buttonEl.addEventListener("click", (evt) => {
			if (!this.disabled) this._onClick?.(evt);
		});
		containerEl?.appendChild(this.buttonEl);
	}

	setButtonText = vi.fn((text: string) => {
		this.buttonEl.textContent = text;
		return this;
	});
	setCta = vi.fn(() => {
		this.buttonEl.classList.add("mod-cta");
		return this;
	});
	setWarning = vi.fn(() => {
		this.buttonEl.classList.add("mod-warning");
		return this;
	});
	setIcon = vi.fn((icon: string) => {
		this.buttonEl.dataset["icon"] = icon;
		return this;
	});
	setTooltip = vi.fn((text: string) => {
		this.buttonEl.setAttribute("aria-label", text);
		return this;
	});
	onClick = vi.fn((cb: (evt: MouseEvent) => void) => {
		this._onClick = cb;
		return this;
	});
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		this.buttonEl.disabled = disabled;
		return this;
	}
}

export class ExtraButtonComponent implements Disableable {
	extraSettingsEl: HTMLElement;
	disabled = false;
	private _onClick?: () => void;

	constructor(containerEl?: HTMLElement) {
		this.extraSettingsEl = document.createElement("div");
		this.extraSettingsEl.className = "clickable-icon extra-setting-button";
		this.extraSettingsEl.addEventListener("click", () => {
			if (!this.disabled) this._onClick?.();
		});
		containerEl?.appendChild(this.extraSettingsEl);
	}

	setIcon(icon: string): this {
		this.extraSettingsEl.dataset["icon"] = icon;
		return this;
	}
	setTooltip(text: string): this {
		this.extraSettingsEl.setAttribute("aria-label", text);
		return this;
	}
	onClick(cb: () => void): this {
		this._onClick = cb;
		return this;
	}
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		this.extraSettingsEl.classList.toggle("is-disabled", disabled);
		return this;
	}
}

/**
 * Colour picker: an `<input type="color">`. As in Obsidian (confirmed live,
 * Obsidian 1.15.0, test/live/linker.wordTypes.test.ts), `onChange` fires on the
 * element's `change` event only, once the pick is committed, with the
 * `#rrggbb` value; `input` events while dragging do not call it.
 */
/**
 * Like Obsidian's: onChange fires on the picker's `change` event and also on
 * `setValue`, so a programmatic value reaches the callback (observed live,
 * Obsidian 1.15.0).
 */
export class ColorComponent implements Disableable {
	colorPickerEl: HTMLInputElement;
	disabled = false;
	_onChange?: (value: string) => void;

	constructor(containerEl?: HTMLElement) {
		this.colorPickerEl = document.createElement("input");
		this.colorPickerEl.type = "color";
		this.colorPickerEl.addEventListener("change", () => {
			if (!this.disabled) this._onChange?.(this.colorPickerEl.value);
		});
		containerEl?.appendChild(this.colorPickerEl);
	}

	getValue(): string {
		return this.colorPickerEl.value;
	}
	setValue(value: string): this {
		this.colorPickerEl.value = value;
		this._onChange?.(value);
		return this;
	}
	onChange(cb: (value: string) => void): this {
		this._onChange = cb;
		return this;
	}
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		this.colorPickerEl.disabled = disabled;
		return this;
	}
}

export class DropdownComponent implements Disableable {
	selectEl: HTMLSelectElement;
	disabled = false;
	_onChange?: (value: string) => void;

	constructor(containerEl?: HTMLElement) {
		this.selectEl = document.createElement("select");
		this.selectEl.addEventListener("change", () => {
			this._onChange?.(this.selectEl.value);
		});
		containerEl?.appendChild(this.selectEl);
	}

	getValue(): string {
		return this.selectEl.value;
	}
	addOption = vi.fn((value: string, display: string) => {
		const opt = document.createElement("option");
		opt.value = value;
		opt.textContent = display;
		this.selectEl.appendChild(opt);
		return this;
	});
	addOptions(options: Record<string, string>): this {
		for (const [value, display] of Object.entries(options)) this.addOption(value, display);
		return this;
	}
	setValue = vi.fn((v: string) => {
		this.selectEl.value = v;
		return this;
	});
	onChange = vi.fn((cb: (value: string) => void) => {
		this._onChange = cb;
		return this;
	});
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		this.selectEl.disabled = disabled;
		return this;
	}
}

// --- Setting ---

export class Setting {
	settingEl = makeObsidianEl("div");
	infoEl = makeObsidianEl("div");
	nameEl = makeObsidianEl("div");
	descEl = makeObsidianEl("div");
	controlEl = makeObsidianEl("div");
	components: Disableable[] = [];
	private _containerEl: HTMLElement;

	constructor(containerEl: HTMLElement) {
		this._containerEl = containerEl;
		this.settingEl.className = "setting-item";
		this.infoEl.className = "setting-item-info";
		this.nameEl.className = "setting-item-name";
		this.descEl.className = "setting-item-description";
		this.controlEl.className = "setting-item-control";
		this.infoEl.append(this.nameEl, this.descEl);
		this.settingEl.append(this.infoEl, this.controlEl);
		this._containerEl.appendChild(this.settingEl);
	}

	private add<T extends Disableable>(component: T, cb: (c: T) => unknown): this {
		this.components.push(component);
		cb(component);
		return this;
	}

	setName = vi.fn((name: string) => {
		this.nameEl.textContent = name;
		this.settingEl.setAttribute("data-setting-name", name);
		return this;
	});
	setDesc = vi.fn((desc: string | DocumentFragment) => {
		if (typeof desc === "string") this.descEl.textContent = desc;
		else this.descEl.replaceChildren(desc);
		return this;
	});
	setHeading = vi.fn(() => {
		this.settingEl.classList.add("setting-heading");
		return this;
	});
	setClass(cls: string): this {
		this.settingEl.classList.add(cls);
		return this;
	}
	setTooltip(text: string): this {
		this.nameEl.setAttribute("aria-label", text);
		return this;
	}
	setDisabled(disabled: boolean): this {
		this.settingEl.classList.toggle("is-disabled", disabled);
		for (const component of this.components) component.setDisabled(disabled);
		return this;
	}
	addText = vi.fn((cb: (text: TextComponent) => void) => this.add(new TextComponent(this.controlEl), cb));
	addTextArea = vi.fn((cb: (text: TextAreaComponent) => void) => this.add(new TextAreaComponent(this.controlEl), cb));
	addSearch = vi.fn((cb: (search: SearchComponent) => void) => this.add(new SearchComponent(this.controlEl), cb));
	addToggle = vi.fn((cb: (toggle: ToggleComponent) => void) => this.add(new ToggleComponent(this.controlEl), cb));
	addDropdown = vi.fn((cb: (dropdown: DropdownComponent) => void) => this.add(new DropdownComponent(this.controlEl), cb));
	addButton = vi.fn((cb: (button: ButtonComponent) => void) => this.add(new ButtonComponent(this.controlEl), cb));
	addExtraButton = vi.fn((cb: (button: ExtraButtonComponent) => void) => this.add(new ExtraButtonComponent(this.controlEl), cb));
	addColorPicker = vi.fn((cb: (picker: ColorComponent) => void) => this.add(new ColorComponent(this.controlEl), cb));
}

export class SettingGroup {
	groupEl: HTMLElement;
	headingEl: HTMLElement;
	listEl: HTMLElement;

	constructor(containerEl: HTMLElement) {
		this.groupEl = makeObsidianEl("div");
		this.groupEl.className = "setting-group";
		this.headingEl = makeObsidianEl("div");
		this.headingEl.className = "setting-group-heading";
		this.listEl = makeObsidianEl("div");
		this.listEl.className = "setting-items";
		this.groupEl.append(this.headingEl, this.listEl);
		containerEl.appendChild(this.groupEl);
	}

	setHeading(text: string | DocumentFragment): this {
		if (typeof text === "string") this.headingEl.textContent = text;
		else this.headingEl.replaceChildren(text);
		return this;
	}
	addClass(...classes: string[]): this {
		this.groupEl.classList.add(...classes);
		return this;
	}
	addSetting(cb: (setting: Setting) => void): this {
		cb(new Setting(this.listEl));
		return this;
	}
	addSearch(cb: (component: SearchComponent) => unknown): this {
		cb(new SearchComponent(this.headingEl));
		return this;
	}
	addExtraButton(cb: (component: ExtraButtonComponent) => unknown): this {
		cb(new ExtraButtonComponent(this.headingEl));
		return this;
	}
}

// --- Modals ---

export class Modal {
	app: unknown;
	scope = new Scope();
	containerEl = makeObsidianEl("div");
	modalEl = makeObsidianEl("div");
	titleEl = makeObsidianEl("div");
	contentEl = makeObsidianEl("div");
	isOpen = false;
	shouldRestoreSelection = false;

	constructor(app: unknown) {
		this.app = app;
		this.containerEl.className = "modal-container";
		this.modalEl.className = "modal";
		this.titleEl.className = "modal-title";
		this.contentEl.className = "modal-content";
		this.modalEl.append(this.titleEl, this.contentEl);
		this.containerEl.appendChild(this.modalEl);
	}

	open(): void {
		if (this.isOpen) return;
		this.isOpen = true;
		document.body.appendChild(this.containerEl);
		this.onOpen();
	}

	close(): void {
		if (!this.isOpen) return;
		this.isOpen = false;
		this.containerEl.remove();
		this.onClose();
	}

	setTitle(title: string): this {
		this.titleEl.textContent = title;
		return this;
	}

	setContent(content: string | DocumentFragment): this {
		if (typeof content === "string") this.contentEl.textContent = content;
		else this.contentEl.replaceChildren(content);
		return this;
	}

	onOpen(): void | Promise<void> {}
	onClose(): void {}
}

export abstract class SuggestModal<T> extends Modal {
	limit = 100;
	emptyStateText = "No results found.";
	inputEl: HTMLInputElement;
	resultContainerEl = makeObsidianEl("div");
	private _current: T[] = [];
	private _pending: Promise<void> = Promise.resolve();

	constructor(app: unknown) {
		super(app);
		this.inputEl = document.createElement("input");
		this.inputEl.className = "prompt-input";
		this.resultContainerEl.className = "prompt-results";
		this.modalEl.prepend(this.inputEl);
		this.modalEl.appendChild(this.resultContainerEl);
		this.inputEl.addEventListener("input", () => this._update());
	}

	abstract getSuggestions(query: string): T[] | Promise<T[]>;
	abstract renderSuggestion(value: T, el: HTMLElement): void;
	abstract onChooseSuggestion(item: T, evt: MouseEvent | KeyboardEvent): void;

	open(): void {
		super.open();
		this._update();
	}

	setPlaceholder(placeholder: string): void {
		this.inputEl.placeholder = placeholder;
	}

	setInstructions(_instructions: unknown[]): void {}

	onNoSuggestion(): void {
		this.resultContainerEl.createDiv({ cls: "suggestion-empty", text: this.emptyStateText });
	}

	selectSuggestion(value: T, evt: MouseEvent | KeyboardEvent): void {
		this.close();
		this.onChooseSuggestion(value, evt);
	}

	/** Test hook: wait for the latest suggestion render. */
	_settled(): Promise<void> {
		return this._pending;
	}

	/** Test hook: choose the rendered suggestion at `index`. */
	async _choose(index: number): Promise<void> {
		await this._settled();
		const value = this._current[index];
		if (value === undefined) throw new Error(`No suggestion at index ${index}`);
		this.selectSuggestion(value, new MouseEvent("click"));
	}

	private _update(): void {
		const query = this.inputEl.value;
		this._pending = Promise.resolve(this.getSuggestions(query)).then((suggestions) => {
			if (query !== this.inputEl.value) return;
			this._current = suggestions.slice(0, this.limit);
			this.resultContainerEl.empty();
			if (this._current.length === 0) {
				this.onNoSuggestion();
				return;
			}
			for (const value of this._current) {
				const el = this.resultContainerEl.createDiv({ cls: "suggestion-item" });
				this.renderSuggestion(value, el);
				el.addEventListener("click", (evt) => this.selectSuggestion(value, evt));
			}
		});
	}
}

export interface FuzzyMatch<T> {
	item: T;
	match: { score: number; matches: Array<[number, number]> };
}

export abstract class FuzzySuggestModal<T> extends SuggestModal<FuzzyMatch<T>> {
	abstract getItems(): T[];
	abstract getItemText(item: T): string;
	abstract onChooseItem(item: T, evt: MouseEvent | KeyboardEvent): void;

	getSuggestions(query: string): FuzzyMatch<T>[] {
		const needle = query.toLowerCase();
		const out: FuzzyMatch<T>[] = [];
		for (const item of this.getItems()) {
			const score = subsequenceScore(this.getItemText(item).toLowerCase(), needle);
			if (score !== null) out.push({ item, match: { score, matches: [] } });
		}
		return out.sort((a, b) => b.match.score - a.match.score);
	}

	renderSuggestion(value: FuzzyMatch<T>, el: HTMLElement): void {
		el.setText(this.getItemText(value.item));
	}

	onChooseSuggestion(value: FuzzyMatch<T>, evt: MouseEvent | KeyboardEvent): void {
		this.onChooseItem(value.item, evt);
	}
}

/** Higher is better; null when `needle` is not a subsequence of `text`. */
function subsequenceScore(text: string, needle: string): number | null {
	let at = 0;
	let gaps = 0;
	for (const ch of needle) {
		const found = text.indexOf(ch, at);
		if (found === -1) return null;
		gaps += found - at;
		at = found + 1;
	}
	return -gaps;
}

// --- Notice ---

export class Notice {
	static _instances: Notice[] = [];
	containerEl = makeObsidianEl("div");
	noticeEl = makeObsidianEl("div");
	messageEl = makeObsidianEl("div");
	message = "";
	hidden = false;

	constructor(
		message: string | DocumentFragment,
		public timeout?: number,
	) {
		this.noticeEl.className = "notice";
		this.noticeEl.appendChild(this.messageEl);
		this.containerEl.appendChild(this.noticeEl);
		this.setMessage(message);
		Notice._instances.push(this);
	}

	setMessage(message: string | DocumentFragment): this {
		if (typeof message === "string") this.messageEl.textContent = message;
		else this.messageEl.replaceChildren(message);
		this.message = this.messageEl.textContent ?? "";
		return this;
	}

	hide(): void {
		this.hidden = true;
	}

	static _reset(): void {
		Notice._instances.length = 0;
	}
}

// --- Menu ---

export class MenuItem {
	title = "";
	icon: string | null = null;
	section: string | null = null;
	checked: boolean | null = null;
	disabled = false;
	_callback?: (evt: MouseEvent | KeyboardEvent) => unknown;

	setTitle(title: string | DocumentFragment): this {
		this.title = typeof title === "string" ? title : (title.textContent ?? "");
		return this;
	}
	setIcon(icon: string | null): this {
		this.icon = icon;
		return this;
	}
	setSection(section: string): this {
		this.section = section;
		return this;
	}
	setChecked(checked: boolean | null): this {
		this.checked = checked;
		return this;
	}
	setDisabled(disabled: boolean): this {
		this.disabled = disabled;
		return this;
	}
	onClick(callback: (evt: MouseEvent | KeyboardEvent) => unknown): this {
		this._callback = callback;
		return this;
	}
}

export class Menu extends Component {
	/** Every menu created since the last reset, oldest first. */
	static _instances: Menu[] = [];
	items: MenuItem[] = [];
	shown = false;
	/** Where `showAtPosition` placed it, with the document it was given. */
	position: { x: number; y: number; doc?: Document } | null = null;
	/** The event `showAtMouseEvent` got. */
	mouseEvent: MouseEvent | null = null;
	private readonly hideCallbacks: Array<() => unknown> = [];

	constructor() {
		super();
		Menu._instances.push(this);
	}

	static _reset(): void {
		Menu._instances.length = 0;
	}

	addItem(cb: (item: MenuItem) => unknown): this {
		const item = new MenuItem();
		this.items.push(item);
		cb(item);
		return this;
	}
	addSeparator(): this {
		return this;
	}
	showAtMouseEvent(evt: MouseEvent): this {
		this.shown = true;
		this.mouseEvent = evt;
		return this;
	}
	showAtPosition(position: { x: number; y: number }, doc?: Document): this {
		this.shown = true;
		this.position = { x: position.x, y: position.y, doc };
		return this;
	}
	onHide(callback: () => unknown): void {
		this.hideCallbacks.push(callback);
	}
	/** Closes a shown menu and runs its `onHide` callbacks, as Obsidian does. */
	hide(): this {
		if (!this.shown) return this;
		this.shown = false;
		for (const cb of this.hideCallbacks) cb();
		return this;
	}

	/** Test hook: click the item with this title; a shown menu closes afterwards. */
	_click(title: string, evt: MouseEvent | KeyboardEvent = new MouseEvent("click")): void {
		const item = this.items.find((i) => i.title === title);
		if (!item) throw new Error(`No menu item "${title}"`);
		if (!item.disabled) item._callback?.(evt);
		this.hide();
	}
}


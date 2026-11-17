/**
 * AbstractInputSuggest: suggestions under a text input. Typing (an `input`
 * event) renders `getSuggestions(value)` into `suggestEl`; choosing one calls
 * `selectSuggestion`, which by default runs the `onSelect` callback and
 * closes. Test hooks: `_settled()`, `_rendered()`, `_choose(index)`.
 */

import { makeObsidianEl } from "./dom";

export abstract class PopoverSuggest<T> {
	app: unknown;
	suggestEl = makeObsidianEl("div");
	protected _current: T[] = [];

	constructor(app: unknown) {
		this.app = app;
		this.suggestEl.className = "suggestion-container";
	}

	abstract renderSuggestion(value: T, el: HTMLElement): void;
	abstract selectSuggestion(value: T, evt: MouseEvent | KeyboardEvent): void;

	open(): void {
		document.body.appendChild(this.suggestEl);
	}

	close(): void {
		this._current = [];
		this.suggestEl.empty();
		this.suggestEl.remove();
	}
}

export abstract class AbstractInputSuggest<T> extends PopoverSuggest<T> {
	limit = 100;
	private readonly _inputEl: HTMLInputElement | HTMLDivElement;
	private _onSelect: ((value: T, evt: MouseEvent | KeyboardEvent) => unknown) | null = null;
	private _pending: Promise<void> = Promise.resolve();

	constructor(app: unknown, textInputEl: HTMLInputElement | HTMLDivElement) {
		super(app);
		this._inputEl = textInputEl;
		textInputEl.addEventListener("input", () => this._update());
	}

	abstract getSuggestions(query: string): T[] | Promise<T[]>;

	setValue(value: string): void {
		if (this._inputEl instanceof HTMLInputElement) this._inputEl.value = value;
		else this._inputEl.textContent = value;
	}

	getValue(): string {
		return this._inputEl instanceof HTMLInputElement ? this._inputEl.value : (this._inputEl.textContent ?? "");
	}

	onSelect(callback: (value: T, evt: MouseEvent | KeyboardEvent) => unknown): this {
		this._onSelect = callback;
		return this;
	}

	selectSuggestion(value: T, evt: MouseEvent | KeyboardEvent): void {
		this._onSelect?.(value, evt);
		this.close();
	}

	/** Test hook: wait for the latest suggestion render. */
	_settled(): Promise<void> {
		return this._pending;
	}

	/** Test hook: the rendered suggestion texts. */
	_rendered(): string[] {
		return Array.from(this.suggestEl.querySelectorAll(".suggestion-item"), (el) => el.textContent ?? "");
	}

	/** Test hook: choose the rendered suggestion at `index`. */
	async _choose(index: number): Promise<void> {
		await this._settled();
		const value = this._current[index];
		if (value === undefined) throw new Error(`No suggestion at index ${index}`);
		this.selectSuggestion(value, new MouseEvent("click"));
	}

	private _update(): void {
		const query = this.getValue();
		this._pending = Promise.resolve(this.getSuggestions(query)).then((suggestions) => {
			if (query !== this.getValue()) return;
			this.suggestEl.empty();
			this._current = suggestions.slice(0, this.limit);
			if (this._current.length === 0) return this.close();
			this.open();
			for (const value of this._current) {
				const el = this.suggestEl.createDiv({ cls: "suggestion-item" });
				this.renderSuggestion(value, el);
				el.addEventListener("click", (evt) => this.selectSuggestion(value, evt));
			}
		});
	}
}

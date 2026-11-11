/**
 * Minimal form harness: a mounted, Obsidian-augmented container with query
 * helpers and typing (plain and IME). Grows with FormView (plan Phase 4).
 */

import { augmentEl } from "../__mocks__/obsidian";
import { type ImePlatform, dispatchImeSequence, imeCompositionSequence } from "./ime";

type TextField = HTMLInputElement | HTMLTextAreaElement;

export interface FormHarness {
	container: HTMLElement;
	query<T extends Element = HTMLElement>(selector: string): T | null;
	queryAll<T extends Element = HTMLElement>(selector: string): T[];
	getByText(text: string): HTMLElement;
	getByLabel(label: string): HTMLElement;
	type(el: TextField, text: string): void;
	typeIme(el: TextField, text: string, platform: ImePlatform): void;
	press(el: HTMLElement, key: string, init?: KeyboardEventInit): void;
	click(el: HTMLElement): void;
	unmount(): void;
}

export function mountForm(): FormHarness {
	const container = augmentEl(document.createElement("div"));
	document.body.appendChild(container);
	return harnessFor(container);
}

/** The same helpers over an existing, mounted element (e.g. a view's container). */
export function harnessFor(container: HTMLElement): FormHarness {
	const queryAll = <T extends Element = HTMLElement>(selector: string): T[] => [...container.querySelectorAll<T>(selector)];

	const getByText = (text: string): HTMLElement => {
		const match = queryAll("*").find((el) => el.textContent?.trim() === text && ![...el.children].some((c) => c.textContent?.trim() === text));
		if (!match) throw new Error(`No element with text "${text}"`);
		return match;
	};

	return {
		container,
		query: <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector),
		queryAll,
		getByText,
		getByLabel(label) {
			const labelEl = getByText(label);
			const id = labelEl.getAttribute("for");
			const target = id ? container.querySelector<HTMLElement>(`[id="${id.replace(/"/g, '\\"')}"]`) : labelEl.querySelector<HTMLElement>("input, textarea, select");
			if (!target) throw new Error(`No control labelled "${label}"`);
			return target;
		},
		type(el, text) {
			for (const ch of text) {
				el.value += ch;
				el.dispatchEvent(new InputEvent("input", { data: ch, inputType: "insertText", bubbles: true }));
			}
		},
		typeIme(el, text, platform) {
			dispatchImeSequence(el, imeCompositionSequence(platform, text, { base: el.value }));
		},
		press(el, key, init = {}) {
			el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
		},
		click(el) {
			el.click();
		},
		unmount() {
			container.remove();
		},
	};
}

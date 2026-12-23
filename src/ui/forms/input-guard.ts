/**
 * Input guard (SDD Interaction Design: Keyboard; PRD AC-18.1, AC-18.2): one
 * listener set on the form root tracks IME composition with `imeReducer` and
 * turns keydowns into form actions with `keyAction`. A keydown a widget has
 * already handled (`defaultPrevented`, e.g. the combobox's "new" row or an
 * open dropdown's Esc) is left alone, so field-local actions take
 * precedence. Plain Enter moves on only from text inputs, selects and
 * checkboxes; on a button it stays the button's own activation.
 */

import { Platform, type Component } from "obsidian";
import type { Schedule } from "../../core/form/store";
import { ownWindow } from "../dom";
import { IDLE_IME, imeReducer, keyAction, type ImeState, type KeyInput } from "../../core/form/submit-guard";

export type GuardAction = "submit" | "next" | "cancel";

export interface InputGuardOptions {
	root: HTMLElement;
	/** Owns the listeners and the pending tick (removed on unload). */
	owner: Component;
	/** Window-bound timer for the one-tick `justComposed` flag. */
	schedule: Schedule;
	onComposing: (composing: boolean) => void;
	onAction: (action: GuardAction, target: HTMLElement) => void;
}

/** `keyCode` is deprecated but still the only IME signal on Android (229). */
export function legacyKeyCode(e: KeyboardEvent): number {
	const legacy: { keyCode?: unknown } = e;
	return typeof legacy.keyCode === "number" ? legacy.keyCode : 0;
}

function keyInput(e: KeyboardEvent): KeyInput {
	return {
		key: e.key,
		keyCode: legacyKeyCode(e),
		isComposing: e.isComposing,
		metaKey: e.metaKey,
		ctrlKey: e.ctrlKey,
		shiftKey: e.shiftKey,
		altKey: e.altKey,
	};
}

/** The event target as an element of any window (popout-safe, see `ownWindow`). */
export function elementOf(target: EventTarget | null): HTMLElement | null {
	if (typeof target !== "object" || target === null || !("win" in target)) return null;
	const node = target as Node;
	return node instanceof ownWindow(node).HTMLElement ? node : null;
}

/** Plain Enter means "next field" only where it has no meaning of its own. */
function movesOn(target: HTMLElement): boolean {
	const win = ownWindow(target);
	if (target instanceof win.HTMLSelectElement) return true;
	return target instanceof win.HTMLInputElement && !["button", "submit", "reset"].includes(target.type);
}

export interface InputGuard {
	/**
	 * Decides a keydown from outside the DOM listener: Obsidian's keymap hands
	 * Mod+Enter to the active view's scope before any DOM listener sees it
	 * (live 1.15.0). True when the form acted (the event is then cancelled);
	 * false while an IME composes or when the target is not in the form.
	 */
	handleKey(e: KeyboardEvent): boolean;
}

export function attachInputGuard(opts: InputGuardOptions): InputGuard {
	const { root, owner } = opts;
	let ime: ImeState = IDLE_IME;
	let cancelTick: (() => void) | null = null;
	owner.register(() => cancelTick?.());

	const signal = (s: "start" | "end" | "tick"): void => {
		ime = imeReducer(ime, s);
	};
	owner.registerDomEvent(root, "compositionstart", () => {
		signal("start");
		opts.onComposing(true);
	});
	owner.registerDomEvent(root, "compositionend", () => {
		signal("end");
		opts.onComposing(false);
		cancelTick?.();
		cancelTick = opts.schedule(() => {
			cancelTick = null;
			signal("tick");
		}, 0);
	});
	const handleKey = (e: KeyboardEvent): boolean => {
		const target = elementOf(e.target);
		if (e.defaultPrevented || target === null || !root.contains(target)) return false;
		const action = keyAction(keyInput(e), { ime, multiline: target instanceof ownWindow(target).HTMLTextAreaElement, isMac: Platform.isMacOS });
		if (action === "none" || (action === "next" && !movesOn(target))) return false;
		e.preventDefault();
		opts.onAction(action, target);
		return true;
	};
	owner.registerDomEvent(root, "keydown", (e) => void handleKey(e));
	return { handleKey };
}

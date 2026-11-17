/**
 * Scope, Keymap, writable Platform, debounce, setIcon and the failing
 * `requestUrl` (zero-network guard, AC-8.4).
 */

import { networkViolation } from "../../helpers/guards";

export type Modifier = "Mod" | "Ctrl" | "Meta" | "Shift" | "Alt";
export type PaneType = "tab" | "split" | "window";

// --- Platform ---

const DESKTOP_DEFAULTS = {
	isDesktop: true,
	isMobile: false,
	isDesktopApp: true,
	isMobileApp: false,
	isIosApp: false,
	isAndroidApp: false,
	isPhone: false,
	isTablet: false,
	isMacOS: false,
	isWin: false,
	isLinux: true,
	isSafari: false,
	resourcePathPrefix: "app://local/",
};

/** Writable; reset after every jsdom test by `resetPlatform()`. */
export const Platform = { ...DESKTOP_DEFAULTS };

export function resetPlatform(): void {
	Object.assign(Platform, DESKTOP_DEFAULTS);
}

// --- Keymap & Scope ---

type ModifierEvent = Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

function hasModifier(evt: ModifierEvent, modifier: Modifier): boolean {
	switch (modifier) {
		case "Mod":
			return Platform.isMacOS ? evt.metaKey : evt.ctrlKey;
		case "Ctrl":
			return evt.ctrlKey;
		case "Meta":
			return evt.metaKey;
		case "Shift":
			return evt.shiftKey;
		case "Alt":
			return evt.altKey;
	}
}

export class Keymap {
	private readonly scopes: Scope[] = [];

	pushScope(scope: Scope): void {
		this.scopes.push(scope);
	}

	popScope(scope: Scope): void {
		const index = this.scopes.lastIndexOf(scope);
		if (index >= 0) this.scopes.splice(index, 1);
	}

	static isModifier(evt: ModifierEvent, modifier: Modifier): boolean {
		return hasModifier(evt, modifier);
	}

	static isModEvent(evt?: Event | null): PaneType | boolean {
		if (!evt) return false;
		if (evt instanceof MouseEvent && evt.button === 1) return "tab";
		const e = evt as Partial<ModifierEvent>;
		const mods: ModifierEvent = { ctrlKey: !!e.ctrlKey, metaKey: !!e.metaKey, shiftKey: !!e.shiftKey, altKey: !!e.altKey };
		if (!hasModifier(mods, "Mod")) return false;
		if (mods.altKey && mods.shiftKey) return "window";
		if (mods.altKey) return "split";
		return "tab";
	}
}

export interface KeymapEventHandler {
	scope: Scope;
	modifiers: Modifier[] | null;
	key: string | null;
	func: (evt: KeyboardEvent, ctx: { key: string; vkey: string; modifiers: string }) => false | unknown;
}

const ALL_MODIFIERS: Modifier[] = ["Mod", "Shift", "Alt", "Ctrl", "Meta"];

export class Scope {
	keys: KeymapEventHandler[] = [];

	constructor(private readonly parent?: Scope) {}

	register(modifiers: Modifier[] | null, key: string | null, func: KeymapEventHandler["func"]): KeymapEventHandler {
		const handler: KeymapEventHandler = { scope: this, modifiers, key, func };
		this.keys.push(handler);
		return handler;
	}

	unregister(handler: KeymapEventHandler): void {
		this.keys = this.keys.filter((h) => h !== handler);
	}

	/**
	 * Test hook: route a key event like Obsidian's keymap does. Returns true
	 * when a handler (here or in a parent scope) matched.
	 */
	_dispatch(evt: KeyboardEvent): boolean {
		for (const handler of this.keys) {
			if (!matches(handler, evt)) continue;
			const result = handler.func(evt, { key: evt.key, vkey: evt.key, modifiers: "" });
			if (result === false) evt.preventDefault();
			return true;
		}
		return this.parent?._dispatch(evt) ?? false;
	}
}

function matches(handler: KeymapEventHandler, evt: KeyboardEvent): boolean {
	if (handler.key !== null && handler.key.toLowerCase() !== evt.key.toLowerCase()) return false;
	if (handler.modifiers === null) return true;
	const wanted = handler.modifiers;
	const active = ALL_MODIFIERS.filter((m) => hasModifier(evt, m));
	const expanded = new Set<Modifier>(wanted.flatMap((m) => (m === "Mod" ? ["Mod", Platform.isMacOS ? "Meta" : "Ctrl"] : [m])) as Modifier[]);
	return active.every((m) => expanded.has(m)) && wanted.every((m) => hasModifier(evt, m));
}

// --- debounce ---

export interface Debouncer<T extends unknown[], V> {
	(...args: [...T]): Debouncer<T, V>;
	cancel(): Debouncer<T, V>;
	run(): V | void;
}

/** Obsidian semantics; uses setTimeout so `vi.useFakeTimers()` controls it. */
export function debounce<T extends unknown[], V>(cb: (...args: [...T]) => V, timeout = 0, resetTimer = false): Debouncer<T, V> {
	let timer: ReturnType<typeof setTimeout> | null = null;
	let lastArgs: [...T] | null = null;
	const fire = (): V | void => {
		timer = null;
		if (!lastArgs) return;
		const args = lastArgs;
		lastArgs = null;
		return cb(...args);
	};
	const debounced = ((...args: [...T]) => {
		lastArgs = args;
		if (timer !== null && resetTimer) {
			clearTimeout(timer);
			timer = null;
		}
		if (timer === null) timer = setTimeout(fire, timeout);
		return debounced;
	}) as Debouncer<T, V>;
	debounced.cancel = () => {
		if (timer !== null) clearTimeout(timer);
		timer = null;
		lastArgs = null;
		return debounced;
	};
	debounced.run = () => {
		if (timer !== null) clearTimeout(timer);
		return fire();
	};
	return debounced;
}

// --- Icons ---

export function setIcon(parent: HTMLElement, iconId: string): void {
	parent.replaceChildren();
	parent.dataset["icon"] = iconId;
}

// --- Network ---

/** Zero-network guard: throws and records a violation that fails the test. */
export function requestUrl(request: string | { url: string }): never {
	throw networkViolation("requestUrl", typeof request === "string" ? request : request.url);
}

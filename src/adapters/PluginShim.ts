/**
 * The only code touching `app.plugins` (SDD ADR-13). The registry is
 * undocumented and plugins can be toggled at runtime, so every call looks it
 * up again and every step is guarded: anything unexpected reads as "absent".
 */

import type { App } from "obsidian";

export interface PluginShim {
	/** True while the community plugin `id` is enabled. */
	isEnabled(id: string): boolean;
	/** The loaded plugin object while `id` is enabled, else null. */
	getPlugin(id: string): object | null;
}

export const VIRTUAL_LINKER_ID = "virtual-linker";

interface Registry {
	enabledPlugins: { has(id: string): unknown };
	plugins: unknown;
}

export function createPluginShim(app: App): PluginShim {
	return {
		isEnabled: (id) => guarded(() => enabledIn(registryOf(app), id), false),
		getPlugin: (id) => guarded(() => pluginIn(registryOf(app), id), null),
	};
}

/** Virtual Linker enabled → Manabi's linker starts off (AC-10.6). */
export function isVirtualLinkerEnabled(shim: PluginShim): boolean {
	return shim.isEnabled(VIRTUAL_LINKER_ID);
}

export function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function registryOf(app: App): Registry | null {
	const registry: unknown = (app as unknown as { plugins?: unknown }).plugins;
	if (!isObject(registry)) return null;
	const enabled = registry["enabledPlugins"];
	if (!isObject(enabled) || typeof enabled["has"] !== "function") return null;
	return registry as unknown as Registry;
}

function enabledIn(registry: Registry | null, id: string): boolean {
	return registry !== null && registry.enabledPlugins.has(id) === true;
}

function pluginIn(registry: Registry | null, id: string): object | null {
	if (registry === null || !enabledIn(registry, id) || !isObject(registry.plugins)) return null;
	const plugin = registry.plugins[id];
	return isObject(plugin) ? plugin : null;
}

function guarded<T>(read: () => T, fallback: T): T {
	try {
		return read();
	} catch {
		return fallback;
	}
}

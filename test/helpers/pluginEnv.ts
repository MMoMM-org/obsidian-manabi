/**
 * The real ManabiPlugin on a fake App (T7.1): `load()` as Obsidian does it
 * (onload, then the children added during onload), the stored `data.json`,
 * and counters for what the plugin registered, so the lifecycle tests can
 * check that unload leaves nothing behind.
 */

import { onTestFinished, vi } from "vitest";
import { Plugin as MockPlugin, type App } from "../__mocks__/obsidian";
import { makeApp, type MakeAppOptions } from "./makeApp";
import { settle } from "./formView";
import type { ManabiServices } from "../../src/composition";
import ManabiPlugin from "../../src/main";

export const MANIFEST = { id: "manabi", name: "Manabi", version: "1.0.0" };

export interface PluginEnvOptions extends MakeAppOptions {
	/** The stored `data.json`; default: set up (`initState: "done"`). */
	stored?: unknown;
	/** An App to reuse (two plugin instances, reload). */
	app?: App;
}

export interface PluginEnv {
	app: App;
	plugin: ManabiPlugin;
	/** The plugin as the mock Component (`_runCleanup`, `load`, `unload`). */
	host: MockPlugin;
	services(): ManabiServices;
}

export const SET_UP = { schemaVersion: 1, initState: "done" };

/** Creates the plugin without loading it. */
export function createPlugin(opts: PluginEnvOptions = {}): PluginEnv {
	const app = opts.app ?? makeApp(opts);
	const plugin = new ManabiPlugin(app as never, MANIFEST as never);
	vi.mocked(plugin.loadData).mockResolvedValue(opts.stored === undefined ? SET_UP : opts.stored);
	const host = plugin as unknown as MockPlugin;
	onTestFinished(() => {
		host._runCleanup();
		document.body.empty();
	});
	return {
		app,
		plugin,
		host,
		services: () => {
			if (plugin.services === null) throw new Error("plugin services are not built");
			return plugin.services;
		},
	};
}

/** Creates and loads the plugin, then lets onload finish. */
export async function loadPlugin(opts: PluginEnvOptions = {}): Promise<PluginEnv> {
	const env = createPlugin(opts);
	env.host.load();
	await settle();
	return env;
}

/** Waits (microtasks only, so no timer runs) until onload has built the services. */
export async function untilServices(env: PluginEnv, maxTurns = 50): Promise<ManabiServices> {
	for (let i = 0; i < maxTurns; i++) {
		if (env.plugin.services !== null) return env.plugin.services;
		await Promise.resolve();
	}
	throw new Error("onload did not build the services");
}

/** What a plugin can leave registered on the App. */
export function footprint(app: App): Record<string, number> {
	const ws = app.workspace as unknown as { _listenerCount(name: string): number };
	const vault = app.vault as unknown as { _listenerCount(name: string): number };
	const cache = app.metadataCache as unknown as { _listenerCount(name: string): number };
	const sum = (events: { _listenerCount(name: string): number }, names: string[]) => names.reduce((n, name) => n + events._listenerCount(name), 0);
	return {
		commands: Object.keys(app.commands.commands).length,
		views: app.viewCreators.size,
		codeBlocks: app.codeBlockProcessors.size,
		postProcessors: app.postProcessors.size,
		editorExtensions: app.editorExtensions.length,
		hoverSources: app.hoverLinkSources.size,
		settingTabs: app.setting.pluginTabs.length,
		workspaceListeners: sum(ws, ["file-open", "active-leaf-change", "layout-change", "file-menu", "editor-menu", "files-menu", "css-change"]),
		vaultListeners: sum(vault, ["create", "modify", "delete", "rename"]),
		cacheListeners: sum(cache, ["changed", "deleted", "resolved"]),
	};
}

type TimerHost = Pick<typeof globalThis, "setTimeout" | "clearTimeout" | "setInterval" | "clearInterval">;

/**
 * Counts timeouts and intervals that are scheduled and neither ran nor were
 * cleared, on the global object and on `window` (they may differ in jsdom).
 */
export function trackTimers(): { live(): number } {
	const live = new Set<unknown>();
	const hosts = [...new Set<TimerHost>([globalThis, window as unknown as TimerHost])];
	for (const host of hosts) {
		const setT = host.setTimeout.bind(host);
		const clearT = host.clearTimeout.bind(host);
		const setI = host.setInterval.bind(host);
		const clearI = host.clearInterval.bind(host);
		const spies = [
			vi.spyOn(host, "setTimeout").mockImplementation(((fn: () => void, ms?: number) => {
				const id: unknown = setT(() => {
					live.delete(id);
					fn();
				}, ms);
				live.add(id);
				return id;
			}) as never),
			vi.spyOn(host, "clearTimeout").mockImplementation(((id: unknown) => {
				live.delete(id);
				clearT(id as never);
			}) as never),
			vi.spyOn(host, "setInterval").mockImplementation(((fn: () => void, ms?: number) => {
				const id: unknown = setI(fn, ms);
				live.add(id);
				return id;
			}) as never),
			vi.spyOn(host, "clearInterval").mockImplementation(((id: unknown) => {
				live.delete(id);
				clearI(id as never);
			}) as never),
		];
		onTestFinished(() => {
			for (const spy of spies) spy.mockRestore();
		});
	}
	return { live: () => live.size };
}

export { settle };

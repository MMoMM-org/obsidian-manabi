/**
 * Plugin lifecycle (T7.1; SDD System-Wide Patterns, lifecycle): unload
 * leaves nothing registered, a reload works, an index build is stopped by
 * unload, two instances share nothing, and settings changes reach the
 * ribbon and the linker.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createPlugin, footprint, loadPlugin, settle, trackTimers } from "./helpers/pluginEnv";
import { makeApp } from "./helpers/makeApp";
import { Linker } from "../src/services/Linker";

const FILES = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`Vocab/v${i}.md`, `---\ntags: [manabi/vocab/noun]\nreading: よみ${i}\n---\n`]));

describe("ManabiPlugin unload", () => {
	it("unload → load → unload leaves no listeners, timers, extensions, post-processors or hover sources", async () => {
		const app = makeApp({ files: FILES });
		const before = footprint(app);
		const timers = trackTimers();

		const first = await loadPlugin({ app });
		await first.services().index.whenReady();
		const loaded = footprint(app);
		expect(loaded).not.toEqual(before);
		first.host._runCleanup();
		await settle();
		expect(footprint(app)).toEqual(before);

		const second = await loadPlugin({ app });
		await second.services().index.whenReady();
		await settle();
		expect(footprint(app)).toEqual(loaded);
		second.host.unload();
		await settle();
		expect(footprint(app)).toEqual(before);
		expect(timers.live()).toBe(0);
	});

	it("stops an index build that is still running at unload", async () => {
		const env = createPlugin({ files: FILES });
		const timers = trackTimers();
		env.host.load();
		await Promise.resolve();
		await Promise.resolve();
		await Promise.resolve();
		const services = env.plugin.services;
		if (services === null) throw new Error("not built yet");
		expect(services.index.state).toBe("building");
		env.host.unload();
		await settle(5);
		expect(services.index.state).toBe("building");
		expect(timers.live()).toBe(0);
	});

	it("drops its services on unload", async () => {
		const env = await loadPlugin();
		env.host.unload();
		expect(env.plugin.services).toBeNull();
	});

	it("keeps two plugin instances independent", async () => {
		const a = await loadPlugin({ files: { "Vocab/a.md": FILES["Vocab/v0.md"] ?? "" } });
		const b = await loadPlugin({ files: {} });
		await a.services().index.whenReady();
		await b.services().index.whenReady();
		expect(a.services().index).not.toBe(b.services().index);
		expect(a.services().index.get("Vocab/a.md")?.kind).toBe("vocab");
		expect(b.services().index.get("Vocab/a.md")).toBeUndefined();
		a.host.unload();
		expect(b.app.codeBlockProcessors.size).toBeGreaterThan(0);
		expect(b.services().linker.config).toBeDefined();
	});
});

describe("ManabiPlugin module state", () => {
	it("keeps no module-level mutable state in the entry point and the composition (hot reload)", () => {
		for (const file of ["src/main.ts", "src/composition.ts"]) {
			const text = readFileSync(file, "utf8");
			expect(text.match(/^(let|var) /gm), file).toBeNull();
		}
	});
});

describe("ManabiPlugin settings changes", () => {
	it("AC-22.1 syncs the ribbon after every save", async () => {
		const env = await loadPlugin();
		const icon = vi.mocked(env.plugin.addRibbonIcon).mock.results[0]?.value as HTMLElement;
		env.plugin.settings.ribbon = false;
		await env.plugin.saveSettings();
		expect(icon.style.display).toBe("none");
		env.plugin.settings.ribbon = true;
		await env.plugin.saveSettings();
		expect(icon.style.display).not.toBe("none");
	});

	it("AC-10.5 reconfigures the linker after a linker or folders save, not after other saves", async () => {
		const env = await loadPlugin();
		await env.services().index.whenReady();
		await settle();
		const reconfigure = vi.spyOn(Linker.prototype, "reconfigure");
		env.plugin.settings.romaji.style = "macron";
		await env.plugin.saveSettings();
		expect(reconfigure).not.toHaveBeenCalled();
		env.plugin.settings.linker.excludedFolders = ["Diary"];
		await env.plugin.saveSettings();
		expect(reconfigure).toHaveBeenCalledTimes(1);
		env.plugin.settings.folders.templates = "Tpl";
		await env.plugin.saveSettings();
		expect(reconfigure).toHaveBeenCalledTimes(2);
		reconfigure.mockRestore();
	});

	it("AC-10.6 re-migrates external settings and then syncs the ribbon and reconfigures the linker", async () => {
		const env = await loadPlugin();
		await env.services().index.whenReady();
		const icon = vi.mocked(env.plugin.addRibbonIcon).mock.results[0]?.value as HTMLElement;
		const reconfigure = vi.spyOn(Linker.prototype, "reconfigure");
		vi.mocked(env.plugin.loadData).mockResolvedValue({ schemaVersion: 1, initState: "done", settings: { ribbon: false, romaji: { style: "macron" } } });
		await env.plugin.onExternalSettingsChange();
		expect(env.plugin.settings.romaji).toEqual({ enabled: true, style: "macron", kanaAssist: false });
		expect(icon.style.display).toBe("none");
		expect(reconfigure).toHaveBeenCalledTimes(1);
		reconfigure.mockRestore();
	});

	it("fires the home's initState change when an external change sets the vault up", async () => {
		const env = await loadPlugin({ stored: { schemaVersion: 1, initState: "dismissed" } });
		let changes = 0;
		env.services().views.home.onInitStateChange(() => changes++);
		vi.mocked(env.plugin.loadData).mockResolvedValue({ schemaVersion: 1, initState: "done" });
		await env.plugin.onExternalSettingsChange();
		expect(env.services().views.home.initState()).toBe("done");
		expect(changes).toBe(1);
	});

	it("ignores an external change after unload", async () => {
		const env = await loadPlugin();
		env.host.unload();
		await expect(env.plugin.onExternalSettingsChange()).resolves.toBeUndefined();
	});
});

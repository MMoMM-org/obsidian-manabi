/**
 * Composition: how a settings change reaches the linker (spec 005, #46).
 * Kind order, enabled, excluded folders and folders rebuild the trie
 * (SDD AC-1.4); the numbered-targets option only republishes the snapshot
 * for a redraw (SDD AC-6.3); an external change always rebuilds.
 */

import { describe, expect, it, vi } from "vitest";
import { scan } from "../src/core/linker/trie";
import type { Linker } from "../src/services/Linker";
import { loadPlugin, type PluginEnv } from "./helpers/pluginEnv";

const FILES = {
	"Vocab/水.md": "---\ntags: [manabi/vocab/noun]\n---\nBody\n",
	"Kanji/水.md": "---\ntags: [manabi/kanji]\n---\nBody\n",
};

async function rebuilt(linker: Linker, builds: number): Promise<void> {
	await vi.waitFor(() => {
		if (linker.rebuildCount < builds || linker.rebuilding) throw new Error("rebuild pending");
	});
}

async function ready(): Promise<{ env: PluginEnv; linker: Linker; reconfigure: ReturnType<typeof vi.spyOn>; refreshDisplay: ReturnType<typeof vi.spyOn> }> {
	const env = await loadPlugin({ files: FILES });
	const linker = env.services().linker;
	await rebuilt(linker, 1);
	return { env, linker, reconfigure: vi.spyOn(linker, "reconfigure"), refreshDisplay: vi.spyOn(linker, "refreshDisplay") };
}

function ranked(linker: Linker): string[] {
	return scan("水", linker.trie).flatMap((m) => m.targets.map((t) => t.path));
}

describe("settingsChanged and the linker", () => {
	it("rebuilds with the new kind order and ranks by it", async () => {
		const { env, linker, reconfigure, refreshDisplay } = await ready();
		expect(ranked(linker)).toEqual(["Vocab/水.md", "Kanji/水.md"]);

		env.plugin.settings.linker.kindOrder = ["kanji", "vocab", "grammar"];
		env.services().settingsChanged(false);
		await rebuilt(linker, 2);

		expect(reconfigure).toHaveBeenCalledTimes(1);
		expect(refreshDisplay).not.toHaveBeenCalled();
		expect(ranked(linker)).toEqual(["Kanji/水.md", "Vocab/水.md"]);
	});

	it.each([
		["enabled", (env: PluginEnv) => (env.plugin.settings.linker.enabled = false)],
		["excluded folders", (env: PluginEnv) => (env.plugin.settings.linker.excludedFolders = ["Archive"])],
		["folders", (env: PluginEnv) => (env.plugin.settings.folders.templates = "Other templates")],
	])("rebuilds when %s change", async (_label, change) => {
		const { env, reconfigure, refreshDisplay } = await ready();

		change(env);
		env.services().settingsChanged(false);

		expect(reconfigure).toHaveBeenCalledTimes(1);
		expect(refreshDisplay).not.toHaveBeenCalled();
	});

	it("redraws without a rebuild when numbered targets change", async () => {
		const { env, linker, reconfigure, refreshDisplay } = await ready();
		const before = linker.config;
		const seen = vi.fn();
		linker.onChange(seen);

		env.plugin.settings.linker.numberedTargets = true;
		env.services().settingsChanged(false);

		expect(reconfigure).not.toHaveBeenCalled();
		expect(refreshDisplay).toHaveBeenCalledTimes(1);
		expect(linker.rebuildCount).toBe(1);
		expect(seen).toHaveBeenCalledTimes(1);
		expect(linker.config.display).toMatchObject({ numberedTargets: true });
		expect(linker.config.version).toBe(before.version + 1);
	});

	it("does neither when the linker settings did not change", async () => {
		const { env, linker, reconfigure, refreshDisplay } = await ready();
		const before = linker.config;

		env.plugin.settings.ribbon = false;
		env.services().settingsChanged(false);

		expect(reconfigure).not.toHaveBeenCalled();
		expect(refreshDisplay).not.toHaveBeenCalled();
		expect(linker.config).toBe(before);
	});

	it("rebuilds on an external change even when the linker settings look the same", async () => {
		const { env, reconfigure } = await ready();

		env.services().settingsChanged(true);

		expect(reconfigure).toHaveBeenCalledTimes(1);
	});
});

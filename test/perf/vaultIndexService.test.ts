/**
 * VaultIndexService build budget on a synthetic 20k-note vault (SDD Quality
 * Requirements: no slice > 16 ms with an 8 ms budget, total < 1.5 s desktop,
 * zero `vault.read`). Every generated note classifies, so all 20k are
 * indexed. The metadata cache is warmed first, as Obsidian's is at
 * layout-ready. Medians after a warm-up run (container CPU quota, see
 * docs/ai/memory/troubleshooting.md); the deterministic 8 ms slice rule is
 * pinned in test/services/VaultIndexService.test.ts.
 */

import { describe, expect, it, vi } from "vitest";
import { KIND_IDS } from "../../src/core/schema";
import { defaultData } from "../../src/core/settings";
import { VaultIndexService } from "../../src/services/VaultIndexService";
import { makeApp } from "../helpers/makeApp";
import { generateVaultFiles } from "../helpers/makeVault";
import { expectBudget } from "./budget";

const NOTES = 20_000;
const RUNS = 5;

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? Infinity;
}

describe("VaultIndexService build budget", { concurrent: false }, () => {
	const files = generateVaultFiles({ notes: NOTES, seed: 7 });
	const app = makeApp({ files: Object.fromEntries(files.map((f) => [f.path, f.content])) });
	for (const file of app.vault.getMarkdownFiles()) app.metadataCache.getFileCache(file);
	const settings = defaultData().settings;

	async function buildOnce() {
		const index = new VaultIndexService(app as never, { settings, propWhitelist: ["reading"] });
		index.load();
		await index.whenReady();
		const stats = index.lastBuild;
		const indexed = KIND_IDS.reduce((sum, kind) => sum + index.byKind(kind).length, 0);
		index.unload();
		if (stats === null) throw new Error("build did not finish");
		return { ...stats, indexed };
	}

	it("builds 20k notes in slices under 16 ms and under 1.5 s in total, without vault.read", async () => {
		const read = vi.spyOn(app.vault, "read");
		const cachedRead = vi.spyOn(app.vault, "cachedRead");
		await buildOnce();

		const runs = [];
		for (let i = 0; i < RUNS; i++) runs.push(await buildOnce());

		const slice = median(runs.map((s) => s.longestSliceMs));
		const total = median(runs.map((s) => s.durationMs));
		console.debug(`index build: ${NOTES} notes, median longest slice ${slice.toFixed(2)} ms, median total ${total.toFixed(0)} ms`);

		expect(runs.every((s) => s.notes === NOTES && s.indexed === NOTES)).toBe(true);
		expectBudget("index build longest slice", slice, 16);
		expectBudget("index build total", total, 1500);
		expect(read).not.toHaveBeenCalled();
		expect(cachedRead).not.toHaveBeenCalled();
	}, 60_000);
});

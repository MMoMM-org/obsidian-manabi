/**
 * Incremental update budget on a synthetic 20k-note vault (SDD Quality
 * Requirements / Performance: one note's index + trie patch < 5 ms). Timed
 * from the metadata cache's `changed` event through the VaultIndexService
 * upsert to the linker trie patch of that note. Parsing the note (Obsidian's
 * work) happens before the clock starts; publishing to subscribers is
 * debounced and budgeted in test/perf/indexStore.test.ts. Median and p99
 * after a warm-up (container CPU quota, see docs/ai/memory/troubleshooting.md).
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTrie, LINK_KIND_IDS, type LinkKind, type LinkTerm, type LinkTrie, type NoteTerms } from "../../src/core/linker/trie";
import { KIND_IDS } from "../../src/core/schema";
import { defaultData } from "../../src/core/settings";
import type { NoteSummary } from "../../src/core/types";
import { VaultIndexService } from "../../src/services/VaultIndexService";
import { makeApp } from "../helpers/makeApp";
import { generateVaultFiles } from "../helpers/makeVault";
import { expectBudget } from "./budget";

const NOTES = 20_000;
const WARM_UP = 50;
const UPDATES = 500;
const MAX_UPDATE_MS = 5;

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? Infinity;
}

function percentile(values: number[], p: number): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? Infinity;
}

/** The note's link kind; notes of other kinds (this test indexes every kind) count as vocab. */
function kindOf(summary: NoteSummary): LinkKind {
	return LINK_KIND_IDS.find((kind) => kind === summary.kind) ?? "vocab";
}

function termsOf(summary: NoteSummary): LinkTerm[] {
	return [{ key: summary.title, source: "title" }, ...summary.aliases.map((key): LinkTerm => ({ key, source: "alias" }))];
}

describe("incremental note update at 20k notes", { concurrent: false }, () => {
	let app: ReturnType<typeof makeApp>;
	let index: VaultIndexService;
	let notes: NoteSummary[];
	let trie: LinkTrie;

	beforeAll(async () => {
		const files = generateVaultFiles({ notes: NOTES, seed: 11 });
		app = makeApp({ files: Object.fromEntries(files.map((f) => [f.path, f.content])) });
		for (const file of app.vault.getMarkdownFiles()) app.metadataCache.getFileCache(file);
		index = new VaultIndexService(app as never, { settings: defaultData().settings, propWhitelist: ["reading"] });
		index.load();
		await index.whenReady();
		notes = KIND_IDS.flatMap((kind) => index.byKind(kind));
		trie = buildTrie(notes.map((s): NoteTerms => ({ path: s.path, kind: kindOf(s), terms: termsOf(s) })));
	}, 60_000);

	afterAll(() => index.unload());

	/** Rewrites the note silently and parses it, as Obsidian does before `changed` fires. */
	function edit(path: string, n: number) {
		const file = app.vault.getFileByPath(path);
		const text = app.vault.contentOf(path);
		if (file === null || text === undefined) throw new Error(`missing ${path}`);
		app.vault.seed({ [path]: text.replace(/^aliases:\n/m, `aliases:\n  - かわった${n}\n`) });
		const cache = app.metadataCache.getFileCache(file);
		if (cache === null) throw new Error(`no cache for ${path}`);
		return { file, text, cache };
	}

	it("updates the index and patches the linker trie for one note in < 5 ms (median and p99)", () => {
		expect(notes).toHaveLength(NOTES);

		const timings: number[] = [];
		for (let n = 0; n < WARM_UP + UPDATES; n++) {
			const { file, text, cache } = edit(notes[(n * 37) % notes.length]!.path, n);
			const t0 = performance.now();
			app.metadataCache.trigger("changed", file, text, cache);
			const summary = index.get(file.path);
			if (summary !== undefined) trie.setNote(summary.path, termsOf(summary), kindOf(summary));
			timings.push(performance.now() - t0);
			expect(summary?.aliases).toContain(`かわった${n}`);
		}

		const measured = timings.slice(WARM_UP);
		const mid = median(measured);
		const p99 = percentile(measured, 0.99);
		console.debug(`incremental update: ${notes.length} indexed notes, median ${mid.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms`);
		expectBudget("incremental update median", mid, MAX_UPDATE_MS);
		expectBudget("incremental update p99", p99, MAX_UPDATE_MS);
	}, 60_000);
});

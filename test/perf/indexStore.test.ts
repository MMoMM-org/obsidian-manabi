/**
 * IndexStore budgets on a synthetic 20k-note vault (SDD Quality Requirements:
 * incremental update < 5 ms, note summaries ≤ 400 B average).
 */

import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { createIndexStore, type ClassifyNote, type NoteInput } from "../../src/core/index/store";
import type { NoteSummary } from "../../src/core/types";
import { expectBudget } from "./budget";

const NOTES = 20_000;
const UPDATES = 500;

const classify: ClassifyNote = ({ tags }) => {
	const kindTag = tags.find((t) => t.startsWith("manabi/vocab/") || t === "manabi/kanji" || t === "manabi/grammar");
	if (kindTag === undefined) return null;
	return kindTag.startsWith("manabi/vocab/") ? "vocab" : kindTag === "manabi/kanji" ? "kanji" : "grammar";
};

const WHITELIST = ["reading", "romaji", "meaning_en", "meaning_native", "verb_class", "jlpt", "book_code", "chapter_code"];

/** Fresh strings per note, as the metadata cache would hold them. */
function syntheticNote(i: number, mtime = 1): NoteInput {
	const kind = i % 3;
	const chapter = `manabi/chapter/msa1c${String(i % 40).padStart(2, "0")}`;
	const tags =
		kind === 0
			? [`manabi/vocab/${i % 2 === 0 ? "verb" : "noun"}`, chapter, "linker-include"]
			: kind === 1
				? ["manabi/kanji", chapter, "linker-include"]
				: ["manabi/grammar", `manabi/collection/c${i % 25}`];
	return {
		path: `日本語/語彙/単語${i}.md`,
		mtime,
		tags: tags.map((t) => `${t} `.trim()),
		frontmatter: {
			reading: `たんご${i}`,
			romaji: `tango${i}`,
			meaning_en: `word ${i}`,
			aliases: [`たんご${i}`],
			created: "2026-11-08",
			description: `A longer description that must not be kept in the summary ${i}`,
		},
	};
}

/** Summaries the store built; the store and its maps are garbage afterwards. */
function summariesOf(inputs: NoteInput[]): NoteSummary[] {
	const store = createIndexStore({ classify, propWhitelist: WHITELIST });
	for (const input of inputs) store.upsert(input);
	return inputs.map((input) => store.get(input.path)).filter((s): s is NoteSummary => s !== undefined);
}

const WARM_UP = 50;
const MEMORY_TRIALS = 3;

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? Infinity;
}

function percentile(values: number[], p: number): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? Infinity;
}

/**
 * Heap after full collections, taken from a fresh task: a dead value can
 * still sit in a stack slot of the current frame and skew the reading.
 */
async function settledHeap(): Promise<number> {
	setFlagsFromString("--expose-gc");
	const gc = runInNewContext("gc") as () => void;
	await new Promise((resolve) => setTimeout(resolve, 0));
	gc();
	gc();
	gc();
	return process.memoryUsage().heapUsed;
}

/** Average heap bytes per summary for one build; the summaries are garbage afterwards. */
async function summaryBytes(inputs: NoteInput[]): Promise<number> {
	const before = await settledHeap();
	const summaries = summariesOf(inputs);
	const delta = (await settledHeap()) - before;
	expect(summaries).toHaveLength(NOTES);
	return delta / summaries.length;
}

describe("IndexStore performance", { concurrent: false }, () => {
	it("updates one note in < 5 ms on a 20k-note index (median and p99)", () => {
		const store = createIndexStore({ classify, propWhitelist: WHITELIST });
		for (let i = 0; i < NOTES; i++) store.upsert(syntheticNote(i));
		store.markReady();
		const updates = Array.from({ length: WARM_UP + UPDATES }, (_, n) => {
			const next = syntheticNote((n * 37) % NOTES, 2);
			return { ...next, frontmatter: { ...next.frontmatter, reading: `かわった${n}` } };
		});

		const timings = updates.map((update) => {
			const t0 = performance.now();
			store.publish(store.upsert(update));
			return performance.now() - t0;
		});
		const measured = timings.slice(WARM_UP);

		expect(store.byKind("vocab").length + store.byKind("kanji").length + store.byKind("grammar").length).toBe(NOTES);
		expectBudget("store update median", median(measured), 5);
		expectBudget("store update p99", percentile(measured, 0.99), 5);
	});

	it("keeps note summaries at ≤ 400 B average (median heap delta of 3 builds)", async () => {
		// JSON round trip: flat strings like the metadata cache's, so flattening is not charged to summaries
		const inputs = JSON.parse(JSON.stringify(Array.from({ length: NOTES }, (_, i) => syntheticNote(i)))) as NoteInput[];
		const trials: number[] = [];
		for (let t = 0; t < MEMORY_TRIALS; t++) trials.push(await summaryBytes(inputs));
		expect(inputs).toHaveLength(NOTES); // inputs stay live through every reading
		expectBudget("note summary size", median(trials), 400, "B");
	});
});

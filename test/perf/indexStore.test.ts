/**
 * IndexStore budgets on a synthetic 20k-note vault (SDD Quality Requirements:
 * incremental update < 5 ms, note summaries ≤ 400 B average).
 */

import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { createIndexStore, type ClassifyNote, type NoteInput } from "../../src/core/index/store";
import type { NoteSummary } from "../../src/core/types";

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

/**
 * Heap after a full collection, taken from a fresh task: a dead value can
 * still sit in a stack slot of the current frame and skew the reading.
 */
async function settledHeap(): Promise<number> {
	setFlagsFromString("--expose-gc");
	const gc = runInNewContext("gc") as () => void;
	await new Promise((resolve) => setTimeout(resolve, 0));
	gc();
	gc();
	return process.memoryUsage().heapUsed;
}

describe("IndexStore performance", () => {
	it("updates one note in < 5 ms on a 20k-note index", () => {
		const store = createIndexStore({ classify, propWhitelist: WHITELIST });
		for (let i = 0; i < NOTES; i++) store.upsert(syntheticNote(i));
		store.markReady();
		const updates = Array.from({ length: UPDATES }, (_, n) => {
			const next = syntheticNote((n * 37) % NOTES, 2);
			return { ...next, frontmatter: { ...next.frontmatter, reading: `かわった${n}` } };
		});

		const timings = updates.map((update) => {
			const t0 = performance.now();
			store.publish(store.upsert(update));
			return performance.now() - t0;
		});
		const average = timings.reduce((a, b) => a + b, 0) / UPDATES;
		// p99, so a single GC pause does not fail the budget
		const p99 = [...timings].sort((a, b) => a - b)[Math.floor(UPDATES * 0.99)] ?? Infinity;

		expect(store.byKind("vocab").length + store.byKind("kanji").length + store.byKind("grammar").length).toBe(NOTES);
		expect(average).toBeLessThan(5);
		expect(p99).toBeLessThan(5);
	});

	it("keeps note summaries at ≤ 400 B average (heap delta)", async () => {
		// JSON round trip: flat strings like the metadata cache's, so flattening is not charged to summaries
		const inputs = JSON.parse(JSON.stringify(Array.from({ length: NOTES }, (_, i) => syntheticNote(i)))) as NoteInput[];
		const before = await settledHeap();
		const summaries = summariesOf(inputs);
		const perSummary = ((await settledHeap()) - before) / summaries.length;
		expect(summaries).toHaveLength(NOTES);
		expect(inputs).toHaveLength(NOTES); // inputs stay live through both readings
		expect(perSummary).toBeLessThanOrEqual(400);
	});
});

/**
 * Linker trie budgets (SDD Quality Requirements / Performance): linker
 * structure < 20 MB at 100k keys, one-note patch < 5 ms, Live Preview update
 * ≤ 4 ms desktop per 50-line viewport.
 */

import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { linkMatches } from "../../src/core/linker/exclude";
import { buildTrie, type LinkTerm, type LinkTrie, type NoteTerms } from "../../src/core/linker/trie";
import { expectBudget } from "./budget";

const KEY_COUNT = 100_000;
const KEYS_PER_NOTE = 5;
const MAX_TRIE_BYTES = 20 * 1024 * 1024;
const MAX_PATCH_MS = 5;
const MAX_VIEWPORT_MS = 4;
const VIEWPORT_LINES = 50;
const LINE_UNITS = 80;

/** Deterministic PRNG (mulberry32) so every run measures the same vault. */
function prng(seed: number): () => number {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** 2,000 common CJK ideographs plus hiragana: a realistic Japanese key alphabet. */
const ALPHABET = [
	...Array.from({ length: 2000 }, (_, i) => String.fromCharCode(0x4e00 + i * 3)),
	...Array.from({ length: 83 }, (_, i) => String.fromCharCode(0x3041 + i)),
];

function word(rand: () => number, min: number, max: number): string {
	const length = min + Math.floor(rand() * (max - min + 1));
	let out = "";
	for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(rand() * ALPHABET.length)];
	return out;
}

function makeNotes(rand: () => number): NoteTerms[] {
	return Array.from({ length: KEY_COUNT / KEYS_PER_NOTE }, (_, n) => {
		const title = word(rand, 1, 4);
		const terms: LinkTerm[] = [{ key: title, source: "title" }];
		for (let k = 1; k < KEYS_PER_NOTE; k++) terms.push({ key: title + word(rand, 1, 3), source: "alias" });
		return { path: `Vocab/${n}.md`, terms };
	});
}

function exposeGc(): () => void {
	setFlagsFromString("--expose-gc");
	const gc = runInNewContext("gc") as unknown;
	if (typeof gc !== "function") throw new Error("gc unavailable");
	return () => {
		gc();
		gc();
	};
}

function median(samples: number[]): number {
	const sorted = [...samples].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)]!;
}

function time(run: () => void, rounds = 21): number {
	const samples: number[] = [];
	for (let r = 0; r < rounds; r++) {
		const start = performance.now();
		run();
		samples.push(performance.now() - start);
	}
	return median(samples);
}

describe("linker trie at 100k keys", () => {
	const rand = prng(42);
	const notes = makeNotes(rand);
	const viewport = Array.from({ length: VIEWPORT_LINES }, () => word(rand, LINE_UNITS, LINE_UNITS)).join("\n");
	const gc = exposeGc();

	let trie: LinkTrie;
	let trieBytes = 0;
	let buildMs = 0;

	it("builds within the memory budget", () => {
		gc();
		const before = process.memoryUsage().heapUsed;
		const start = performance.now();
		trie = buildTrie(notes);
		buildMs = performance.now() - start;
		gc();
		trieBytes = process.memoryUsage().heapUsed - before;
		console.debug(
			`linker trie: ${trie.keyCount} keys, ${trie.nodeCount} nodes, ` +
				`${(trieBytes / 1024 / 1024).toFixed(1)} MB, build ${buildMs.toFixed(0)} ms`,
		);
		expect(trie.keyCount).toBeGreaterThan(KEY_COUNT * 0.95);
		expectBudget("linker trie heap", trieBytes, MAX_TRIE_BYTES, "B");
	});

	it("scans a 50-line viewport within the Live Preview budget", () => {
		let found = 0;
		const ms = time(() => {
			found = linkMatches(viewport, trie, { excluded: [{ from: 0, to: LINE_UNITS }], ownPath: null }).length;
		});
		console.debug(`linker scan: ${viewport.length} units, ${found} links, median ${ms.toFixed(3)} ms`);
		expect(found).toBeGreaterThan(0);
		expectBudget("linker viewport scan", ms, MAX_VIEWPORT_MS);
	});

	it("patches one note without a rebuild within the update budget", () => {
		const note = notes[123]!;
		let flip = false;
		const ms = time(() => {
			flip = !flip;
			if (flip) trie.setNote(note.path, [...note.terms, { key: "新しい言葉", source: "alias" }]);
			else trie.removeNote(note.path);
		});
		console.debug(`linker patch: median ${ms.toFixed(3)} ms`);
		expectBudget("linker patch", ms, MAX_PATCH_MS);
	});
});

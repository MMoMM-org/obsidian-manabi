/**
 * Linker trie budgets (SDD Quality Requirements / Performance): linker
 * structure < 20 MB at 100k keys, one-note patch < 5 ms, Live Preview update
 * ≤ 4 ms desktop per 50-line viewport, linker disabled above 500 KB per note.
 */

import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { EditorSelection, EditorState } from "@codemirror/state";
import { Decoration } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { linkMatches } from "../../src/core/linker/exclude";
import { buildTrie, type LinkTrie } from "../../src/core/linker/trie";
import { typedTargets } from "../../src/core/linker/wordType";
import { MAX_LINKED_NOTE_BYTES } from "../../src/services/Linker";
import { AutoLinkWidget, autoLinkRanges, documentFrontmatter } from "../../src/services/linker-cm6";
import { linkerDisplay } from "../helpers/linkerDisplay";
import { expectBudget } from "./budget";
import { KEY_COUNT, KEYS_PER_NOTE, makeLinkerNotes, prng, word } from "./linkerVault";

const MAX_TRIE_BYTES = 20 * 1024 * 1024;
const MAX_PATCH_MS = 5;
const MAX_VIEWPORT_MS = 4;
const VIEWPORT_LINES = 50;
const LINE_UNITS = 80;
/** Share of keys owned by 2-3 notes of mixed kinds in the shared-key scenario (spec 005). */
const SHARED_SHARE = 0.1;

/**
 * A note just under `MAX_LINKED_NOTE_BYTES` (UTF-8): frontmatter, then lines
 * of `LINE_UNITS` key-alphabet units until the next line would reach the cap.
 */
function makeLargeNote(rand: () => number): string {
	const encoder = new TextEncoder();
	const lines = ["---", `title: ${word(rand, 2, 4)}`, `aliases: [${word(rand, 2, 3)}, ${word(rand, 2, 3)}]`, "tags: [vocab]", "---"];
	let bytes = encoder.encode(lines.join("\n")).length;
	for (;;) {
		const line = word(rand, LINE_UNITS, LINE_UNITS);
		const lineBytes = encoder.encode(line).length + 1;
		if (bytes + lineBytes >= MAX_LINKED_NOTE_BYTES) return lines.join("\n");
		lines.push(line);
		bytes += lineBytes;
	}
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
	const notes = makeLinkerNotes(rand);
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

	it("updates a Live Preview viewport at the end of a note just under the size cap within budget", () => {
		const doc = makeLargeNote(prng(7));
		const docBytes = new TextEncoder().encode(doc).length;
		const draft = EditorState.create({ doc });
		const lineCount = draft.doc.lines;
		const firstVisible = lineCount - VIEWPORT_LINES + 1;
		const lineStart = (n: number): number => draft.doc.line(n).from;
		// Two selections on viewport lines: a cursor and a 20-unit range.
		const state = EditorState.create({
			doc,
			selection: EditorSelection.create([
				EditorSelection.cursor(lineStart(firstVisible + 10) + 5),
				EditorSelection.range(lineStart(lineCount - 5), lineStart(lineCount - 5) + 20),
			]),
		});
		const visibleRanges = [{ from: lineStart(firstVisible), to: state.doc.length }];

		// The per-update work of buildDecorations (src/services/linker-cm6.ts).
		// Syntax nodes are an empty list: no Markdown parser runs in node, so
		// syntaxTree(state) would yield none here anyway.
		let found = 0;
		const update = (): void => {
			const last = visibleRanges[visibleRanges.length - 1]!;
			const text = state.sliceDoc(0, state.doc.lineAt(last.to).to);
			const matches = autoLinkRanges({
				text,
				visibleRanges,
				selections: state.selection.ranges,
				nodes: [],
				ownPath: "Vocab/large.md",
				trie,
				frontmatter: documentFrontmatter(state),
			});
			found = Decoration.set(
				matches.map((m) => Decoration.replace({ widget: new AutoLinkWidget(text.slice(m.from, m.to), typedTargets(m.targets, () => null), linkerDisplay()) }).range(m.from, m.to)),
			).size;
		};
		const warmUp = 5;
		const rounds = 21;
		for (let r = 0; r < warmUp; r++) update();
		const ms = time(update, rounds);
		console.debug(
			`linker live preview: note ${docBytes} B (cap ${MAX_LINKED_NOTE_BYTES} B), ${lineCount} lines, ` +
				`${state.doc.length} units, viewport lines ${firstVisible}-${lineCount}, ${found} links, ` +
				`median of ${rounds} after ${warmUp} warm-up ${ms.toFixed(3)} ms`,
		);
		expect(docBytes).toBeLessThan(MAX_LINKED_NOTE_BYTES);
		expect(docBytes).toBeGreaterThan(MAX_LINKED_NOTE_BYTES - 1024);
		expect(documentFrontmatter(state)).not.toBeNull();
		expect(found).toBeGreaterThan(0);
		expectBudget("linker live preview viewport", ms, MAX_VIEWPORT_MS);
	});

	it("patches one note without a rebuild within the update budget", () => {
		const note = notes[123]!;
		let flip = false;
		const ms = time(() => {
			flip = !flip;
			if (flip) trie.setNote(note.path, [...note.terms, { key: "新しい言葉", source: "alias" }], note.kind);
			else trie.removeNote(note.path);
		});
		console.debug(`linker patch: median ${ms.toFixed(3)} ms`);
		expectBudget("linker patch", ms, MAX_PATCH_MS);
	});
});

describe("linker trie at 100k keys with shared keys", () => {
	const rand = prng(42);
	const notes = makeLinkerNotes(rand, { sharedShare: SHARED_SHARE });
	const viewport = Array.from({ length: VIEWPORT_LINES }, () => word(rand, LINE_UNITS, LINE_UNITS)).join("\n");
	const gc = exposeGc();

	let trie: LinkTrie;

	it("heap with shared keys at 100k keys stays under 20 MB", () => {
		gc();
		const before = process.memoryUsage().heapUsed;
		const start = performance.now();
		trie = buildTrie(notes);
		const buildMs = performance.now() - start;
		gc();
		const trieBytes = process.memoryUsage().heapUsed - before;
		console.debug(
			`linker trie (shared ${SHARED_SHARE * 100} %): ${trie.keyCount} keys, ${trie.nodeCount} nodes, ` +
				`${(trieBytes / 1024 / 1024).toFixed(1)} MB, build ${buildMs.toFixed(0)} ms`,
		);
		expect(trie.keyCount).toBe(KEY_COUNT);
		expectBudget("linker trie heap (shared keys)", trieBytes, MAX_TRIE_BYTES, "B");
	});

	it("viewport scan with shared keys stays within 4 ms", () => {
		let found = 0;
		let ambiguous = 0;
		const ms = time(() => {
			const matches = linkMatches(viewport, trie, { excluded: [{ from: 0, to: LINE_UNITS }], ownPath: null });
			found = matches.length;
			ambiguous = matches.filter((m) => m.targets.length > 1).length;
		});
		console.debug(`linker scan (shared keys): ${viewport.length} units, ${found} links, ${ambiguous} ambiguous, median ${ms.toFixed(3)} ms`);
		expect(ambiguous).toBeGreaterThan(0);
		expectBudget("linker viewport scan (shared keys)", ms, MAX_VIEWPORT_MS);
	});

	it("patch with shared keys stays under 5 ms", () => {
		// A note that co-owns keys of other notes: its patch adds and drops owners of shared keys.
		const note = notes.find((n) => n.terms.length > KEYS_PER_NOTE);
		if (note === undefined) throw new Error("no note co-owns a shared key");
		let flip = false;
		const ms = time(() => {
			flip = !flip;
			if (flip) trie.setNote(note.path, [...note.terms, { key: "新しい言葉", source: "alias" }], note.kind);
			else trie.removeNote(note.path);
		});
		console.debug(`linker patch (shared keys): ${note.terms.length} terms, median ${ms.toFixed(3)} ms`);
		expectBudget("linker patch (shared keys)", ms, MAX_PATCH_MS);
	});
});

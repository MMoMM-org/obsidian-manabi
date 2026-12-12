/**
 * Side panel budget on a synthetic 20k-note vault (SDD Quality Requirements /
 * Performance: the side panel opens < 100 ms with 20k notes once the index is
 * ready; no list renders > 100 rows initially). The generated notes are spread
 * over 40 chapters of one book (500 notes each), so a chapter's member list
 * has to be capped. Timed from `openSidePanel` until its leaf has rendered,
 * for a chapter and for a vocab note as the active note; median after a
 * warm-up (container CPU quota, see docs/ai/memory/troubleshooting.md).
 */

import { describe, expect, it } from "vitest";
import { chapterTag } from "../../src/core/schema";
import { SIDE_PANEL_VIEW_TYPE, SidePanelView, openSidePanel } from "../../src/ui/SidePanelView";
import { LIST_CAP } from "../../src/ui/views/shared";
import { Plugin } from "../__mocks__/obsidian";
import { generateVaultFiles } from "../helpers/makeVault";
import { book, chapter } from "../ui/views/fixtures";
import { R, viewEnv, type ViewEnv } from "../ui/views/harness";
import { expectBudget } from "./budget";

const NOTES = 20_000;
const CHAPTERS = 40;
const BOOK_CODE = "PerfB";
const WARM_UP = 3;
const RUNS = 15;
const MAX_OPEN_MS = 100;

const chapterCode = (n: number): string => `${BOOK_CODE}C${String(n).padStart(2, "0")}`;
const chapterPath = (n: number): string => `Books/${chapterCode(n)}.md`;

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)] ?? Infinity;
}

/** The generated vault, each note tagged with one of the book's chapters, plus the book and its chapters. */
function chapteredVault(): Record<string, string> {
	const files: Record<string, string> = { [`Books/${BOOK_CODE}.md`]: book(BOOK_CODE) };
	for (let n = 1; n <= CHAPTERS; n++) files[chapterPath(n)] = chapter(BOOK_CODE, n);
	generateVaultFiles({ notes: NOTES, seed: 13 }).forEach((f, i) => {
		const tag = chapterTag(R, chapterCode((i % CHAPTERS) + 1));
		files[f.path] = f.content.replace(/^tags:\n/m, `tags:\n  - ${tag}\n`);
	});
	return files;
}

describe("side panel at 20k notes", { concurrent: false }, () => {
	let env: ViewEnv;

	async function show(path: string): Promise<void> {
		const file = env.app.vault.getFileByPath(path);
		if (!file) throw new Error(`missing ${path}`);
		await env.app.workspace.getLeaf(false).openFile(file);
	}

	/** Opens the panel `WARM_UP + RUNS` times; returns the median open time and the last panel's element. */
	async function timeOpen(): Promise<{ ms: number; el: HTMLElement }> {
		const timings: number[] = [];
		let el: HTMLElement | null = null;
		for (let r = 0; r < WARM_UP + RUNS; r++) {
			env.app.workspace.detachLeavesOfType(SIDE_PANEL_VIEW_TYPE);
			const t0 = performance.now();
			const leaf = await openSidePanel(env.app.workspace as never);
			timings.push(performance.now() - t0);
			el = (leaf.view as unknown as SidePanelView).contentEl;
		}
		if (el === null) throw new Error("panel did not open");
		return { ms: median(timings.slice(WARM_UP)), el };
	}

	it("opens in < 100 ms for a chapter and a vocab note, with every list capped at 100 rows", async () => {
		env = await viewEnv({ files: chapteredVault() });
		await env.index.whenReady();
		const { app, index, settings, actions } = env.deps;
		new Plugin(env.app).registerView(SIDE_PANEL_VIEW_TYPE, (leaf) => new SidePanelView(leaf as never, { app, index, settings, actions, newNote: () => {} }) as never);
		expect(index.byKind("vocab").length + index.byKind("kanji").length + index.byKind("grammar").length).toBe(NOTES);

		await show(chapterPath(1));
		const chapterOpen = await timeOpen();
		const listSizes = [...chapterOpen.el.querySelectorAll("ul")].map((ul) => ul.querySelectorAll(":scope > li").length);
		expect(chapterOpen.el.textContent).toContain("In this chapter");
		expect(Math.max(...listSizes)).toBeLessThanOrEqual(LIST_CAP);

		const vocab = index.byKind("vocab").find((n) => n.tags.includes(chapterTag(R, chapterCode(1))));
		if (vocab === undefined) throw new Error("no vocab note in chapter 1");
		await show(vocab.path);
		const vocabOpen = await timeOpen();
		expect(vocabOpen.el.textContent).toContain("This note · vocab");

		console.debug(`side panel open: ${NOTES} notes, chapter median ${chapterOpen.ms.toFixed(2)} ms, vocab median ${vocabOpen.ms.toFixed(2)} ms`);
		expectBudget("side panel open (chapter)", chapterOpen.ms, MAX_OPEN_MS);
		expectBudget("side panel open (vocab)", vocabOpen.ms, MAX_OPEN_MS);
		env.index.unload();
	}, 120_000);
});

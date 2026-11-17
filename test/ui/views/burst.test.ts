/**
 * Burst coalescing end to end (SDD Quality Requirements / Performance: a
 * burst of 500 changes yields one change event and at most one render per
 * affected view). The real index with its default 250 ms window feeds the side
 * panel and `manabi-*` blocks; render counts are pass-through spies on the
 * views' own render functions. Timing budgets live in test/perf/.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { Plugin, type WorkspaceLeaf } from "../../__mocks__/obsidian";
import type { IndexChange } from "../../../src/core/types";
import { SIDE_PANEL_VIEW_TYPE, SidePanelView, openSidePanel } from "../../../src/ui/SidePanelView";
import { chapterNotesBlock } from "../../../src/ui/views/ChapterNotes";
import { vocabCardBlock } from "../../../src/ui/views/VocabCard";
import { BOOK, CH1, book, chapter, vocabIn } from "./fixtures";
import { settle, viewEnv } from "./harness";

const CHAPTER = "GenSV1C01";
const BURST = 500;
const BURST_NOTES = 100;
const vocabPath = (i: number): string => `Vocab/ご${String(i).padStart(3, "0")}.md`;
const UNTOUCHED = "Vocab/そと.md";

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.empty();
});

describe("a burst of 500 index changes", () => {
	it("publishes one change event and renders each affected view once, unaffected views not at all", async () => {
		const files: Record<string, string> = { [BOOK]: book(), [CH1]: chapter("GenSV1", 1), [UNTOUCHED]: vocabIn(null, { reading: "そと" }) };
		for (let i = 0; i < BURST_NOTES; i++) files[vocabPath(i)] = vocabIn(CHAPTER, { reading: `ご${i}` });
		const env = await viewEnv({ files, indexDebounceMs: 250 });
		const { app, index, settings, actions } = env.deps;
		new Plugin(env.app).registerView(SIDE_PANEL_VIEW_TYPE, (leaf) => new SidePanelView(leaf as never, { app, index, settings, actions, newNote: () => {} }) as never);

		const card = await env.render("manabi-vocab", vocabPath(0));
		const untouchedCard = await env.render("manabi-vocab", UNTOUCHED);
		const chapterList = await env.render("manabi-chapter-notes", CH1);
		const shown = env.app.vault.getFileByPath(vocabPath(0));
		if (!shown) throw new Error("missing note");
		await env.app.workspace.getLeaf(false).openFile(shown);
		const leaf = (await openSidePanel(env.app.workspace as never)) as unknown as WorkspaceLeaf;
		await settle();
		const panel = (leaf.view as unknown as SidePanelView).contentEl;

		const events: IndexChange[] = [];
		index.subscribe({}, (change) => events.push(change));
		// The build's first publish (every note as added) is still in its window; let it pass first.
		await vi.waitFor(() => expect(events).toHaveLength(1), { timeout: 5_000 });
		events.length = 0;
		const panelRender = vi.spyOn(SidePanelView.prototype as unknown as { render(): void }, "render");
		const cardRender = vi.spyOn(vocabCardBlock, "render");
		const chapterRender = vi.spyOn(chapterNotesBlock, "render");
		const untouchedBefore = untouchedCard.el.firstElementChild;

		vi.useFakeTimers();
		for (let n = 0; n < BURST; n++) {
			const path = vocabPath(n % BURST_NOTES);
			const file = env.app.vault.getFileByPath(path);
			if (!file) throw new Error(`missing ${path}`);
			await env.app.vault.modify(file, vocabIn(CHAPTER, { reading: `ご${n % BURST_NOTES}`, meaning_en: `edit ${n}` }));
		}
		await vi.advanceTimersByTimeAsync(249);
		expect(events).toEqual([]);
		expect(panelRender).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);

		expect(events).toHaveLength(1);
		expect(events[0]?.changed).toHaveLength(BURST_NOTES);
		expect(panelRender).toHaveBeenCalledTimes(1);
		expect(chapterRender).toHaveBeenCalledTimes(1);
		// Both vocab cards share the render function: only the burst note's card renders.
		expect(cardRender).toHaveBeenCalledTimes(1);
		expect(untouchedCard.el.firstElementChild).toBe(untouchedBefore);
		expect(card.el.textContent).toContain(`edit ${BURST - BURST_NOTES}`);
		expect(panel.querySelector(".mnb-panel")).not.toBeNull();
	});
});

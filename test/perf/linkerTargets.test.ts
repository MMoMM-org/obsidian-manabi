/**
 * Target strip budget (spec 005, SDD Quality Requirements / Performance):
 * strip show ≤ 16 ms (one frame) for up to 20 targets. Warn-only like every
 * perf budget (see ./budget.ts); jsdom lays nothing out, so this times the
 * DOM build and placement logic, not browser layout and paint.
 */

import type { HoverParent, Workspace } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import type { LinkTarget } from "../../src/core/linker/trie";
import { typedTargets } from "../../src/core/linker/wordType";
import { createAutoLink } from "../../src/services/autoLink";
import { linkerDisplay } from "../helpers/linkerDisplay";
import { TargetController, type TargetHost } from "../../src/services/linker-targets";
import { expectBudget } from "./budget";

const MAX_STRIP_SHOW_MS = 16;
const TARGET_COUNT = 20;
const WARM_UP_ROUNDS = 10;
const ROUNDS = 50;
const KINDS = ["vocab", "kanji", "grammar"] as const;
const TITLES = ["さん", "山", "三", "参", "産", "散", "算", "酸", "桟", "蚕"];

function makeTargets(): LinkTarget[] {
	return Array.from({ length: TARGET_COUNT }, (_, i) => {
		const kind = KINDS[i % KINDS.length]!;
		const title = `${TITLES[i % TITLES.length]!}${i < TITLES.length ? "" : "-2"}`;
		return { path: `${kind}/${title}.md`, kind };
	});
}

function makeHost(): TargetHost {
	const workspace = { trigger: vi.fn(), openLinkText: vi.fn(async () => {}) };
	const hoverParent: HoverParent = { hoverPopover: null };
	return { workspace: workspace as unknown as Workspace, sourcePath: "Notes/日記.md", hoverParent };
}

function median(samples: number[]): number {
	const sorted = [...samples].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)]!;
}

describe("target strip", () => {
	it("strip show for 20 targets stays within one frame", () => {
		const controller = new TargetController();
		controller.load();
		const host = makeHost();
		const targets = makeTargets();
		const link = createAutoLink("さん", typedTargets(targets, () => null), linkerDisplay());
		document.body.createEl("p").append("田中", link, "は先生です。");

		// Hover entry point: builds the strip's entries, appends and places it.
		const showAndHide = (): number => {
			const start = performance.now();
			controller.pointerEnter(link, host);
			const elapsed = performance.now() - start;
			controller.hideStrip();
			return elapsed;
		};
		for (let i = 0; i < WARM_UP_ROUNDS; i++) showAndHide();
		const samples = Array.from({ length: ROUNDS }, showAndHide);
		controller.pointerEnter(link, host);
		const entryCount = document.querySelectorAll(".mnb-target-entry").length;
		controller.unload();

		const ms = median(samples);
		console.debug(`linker strip: ${TARGET_COUNT} targets, median ${ms.toFixed(3)} ms over ${ROUNDS} rounds`);
		expect(entryCount).toBe(TARGET_COUNT);
		expectBudget("linker strip show (20 targets)", ms, MAX_STRIP_SHOW_MS);
	});
});

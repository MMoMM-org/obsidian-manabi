/**
 * `manabi-home` in the home note (mockups/index.html: Home; PRD Feature 14,
 * SDD AC-14.1–AC-14.3): counts per note type, Continue with the last
 * chapter and the recently changed study notes; a welcome with the first
 * actions while no Manabi note exists; the "Initialize vault" banner first
 * while the vault is not set up. The guide line shows at most once.
 */

import type { Component } from "obsidian";
import { KIND_IDS } from "../../core/schema";
import { buildOverview, changedLabel, type Overview } from "../../core/overview";
import type { IndexChange, KindId, NoteSummary } from "../../core/types";
import { externalLink } from "../settings/context";
import { changedNotes, type BlockDef, type BlockView } from "./block";
import { actionButton, noteLink, noteRow, renderMissing } from "./shared";

/** The guide is the README on GitHub (SDD AC-14.2). */
export const GUIDE_URL = "https://github.com/MMoMM-org/obsidian-manabi";

const COUNT_LABELS: Record<KindId, string> = {
	vocab: "vocab",
	kanji: "kanji",
	grammar: "grammar",
	collection: "collections",
	note: "notes",
	book: "books",
	chapter: "chapters",
	exercise: "exercises",
};

function allNotes(view: BlockView): NoteSummary[] {
	return KIND_IDS.flatMap((k) => view.deps.index.byKind(k));
}

function renderGuide(parent: HTMLElement): void {
	const line = parent.createEl("p", { cls: "mnb-view-help mnb-home-guide" });
	line.appendText("Need more information? ");
	externalLink(line, "Read the Manabi guide ↗", GUIDE_URL);
	line.appendText(" (opens webpage)");
}

function renderInitBanner(view: BlockView): void {
	const banner = view.el.createDiv({ cls: "mnb-banner mod-info", attr: { role: "status" } });
	banner.createEl("p", { text: "Manabi has not set up its folders and templates in this vault yet." });
	actionButton(view.scope, banner, { label: "Initialize vault", cta: true, onClick: () => view.deps.home.initialize() });
}

function renderWelcome(view: BlockView, withGuide: boolean): void {
	const callout = view.el.createDiv({ cls: "callout mnb-home-welcome", attr: { "data-callout": "ganbarou" } });
	callout.createDiv({ cls: "callout-title" }).createDiv({ cls: "callout-title-inner", text: "ganbarou · がんばろう" });
	const content = callout.createDiv({ cls: "callout-content" });
	content.createEl("p", { text: "Welcome. Start with one word or register your textbook." });
	const bar = content.createDiv({ cls: "mnb-view-actions" });
	const { actions } = view.deps;
	actionButton(view.scope, bar, { label: "Create your first vocab", cta: true, onClick: () => actions.create("vocab", null) });
	actionButton(view.scope, bar, { label: "Add a book", onClick: () => actions.create("book", null) });
	if (withGuide) renderGuide(content);
}

function renderCounts(el: HTMLElement, overview: Overview): void {
	const grid = el.createDiv({ cls: "mnb-home-counts" });
	for (const kind of KIND_IDS) {
		const tile = grid.createDiv({ cls: "mnb-home-stat" });
		tile.createEl("b", { text: String(overview.counts[kind]) });
		tile.createSpan({ text: COUNT_LABELS[kind] });
	}
}

function renderContinue(view: BlockView, overview: Overview, now: number): void {
	const { lastChapterCode: code, lastChapterNote: source } = overview;
	if (code === null || source === null) return;
	view.el.createEl("h2", { cls: "mnb-home-heading", text: "Continue with" });
	const line = view.el.createDiv({ cls: "mnb-home-continue" });
	const chapter = view.deps.index.chapterByCode(code);
	if (chapter === undefined) renderMissing(line, `chapter “${code}”`);
	else noteLink(line, chapter);
	line.createSpan({ cls: "mnb-view-meta", text: ` · last changed note: ${source.title}, ${changedLabel(source.mtime, now)}` });
}

function renderRecent(view: BlockView, overview: Overview, now: number): void {
	if (overview.recent.length === 0) return;
	view.el.createEl("h2", { cls: "mnb-home-heading", text: "Recently changed" });
	const list = view.el.createEl("ul", { cls: "mnb-view-list mnb-home-recent" });
	for (const n of overview.recent) noteRow(list.createEl("li"), n, `${n.kind ?? ""} · ${changedLabel(n.mtime, now)}`);
}

function render(view: BlockView): void {
	const overview = buildOverview(allNotes(view), view.deps.settings().tagRoot);
	const notSetUp = view.deps.home.initState() !== "done";
	if (notSetUp) renderInitBanner(view);
	if (overview.empty) {
		renderWelcome(view, true);
		return;
	}
	if (notSetUp) renderGuide(view.el);
	const now = Date.now();
	renderCounts(view.el, overview);
	renderContinue(view, overview, now);
	renderRecent(view, overview, now);
}

/** Any Manabi note added, removed or changed alters counts or the lists. */
function affects(change: IndexChange): boolean {
	return changedNotes(change).some((n) => n.kind !== null);
}

function watch(view: () => BlockView, owner: Component, rerender: () => void): void {
	owner.register(view().deps.home.onInitStateChange(rerender));
}

export const homeBlock: BlockDef = { language: "manabi-home", render, affects, watch };

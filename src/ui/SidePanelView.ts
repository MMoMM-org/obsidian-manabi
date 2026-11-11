/**
 * Manabi side panel (mockups/index.html: Side panel; PRD AC-14.4; SDD
 * Implementation Gotchas). For the active Manabi note: its actions first,
 * then where it belongs (book › chapter › note), its neighbours and related
 * notes; then "New Manabi note…", "Continue with" (last chapter) and the
 * recent notes, collapsed. Counts stay on the home view.
 *
 * The active note comes from `getActiveFile()` at open and `file-open`
 * afterwards. When a leaf becomes active (`active-leaf-change`), a note it
 * shows becomes the active note, and a leaf without one keeps the last
 * note: the panel's own leaf (Implementation Gotchas), a form or a sidebar.
 * For those `getActiveFile()` returns the most recently active file, which
 * can be a note the panel already dropped, so the leaf's view is read
 * instead. `file-open` with no file drops the note only once no tab shows
 * it. `navigation = false`, so `getLeaf(false)` never reuses the panel. T7.1
 * registers the view type; the `open-side-panel` command (T5.3) calls
 * `openSidePanel`.
 */

import { Component, ItemView, Keymap, MarkdownView, type Workspace, type WorkspaceLeaf } from "obsidian";
import { buildOverview } from "../core/overview";
import { chapterMembers, chapterNeighbours, memberNeighbours, placeOf, relatedCollections, relatedKanji, type Neighbours, type Place } from "../core/place";
import { KIND_IDS, PROP } from "../core/schema";
import { nfc } from "../core/text";
import type { KindId, NoteSummary } from "../core/types";
import { elementOf } from "./forms/input-guard";
import type { ViewDeps } from "./views/block";
import { LOADING_TEXT, actionButton, cappedList, manabiNotes, noteLink, noteRow, renderBlockError, renderMissing, textProp, type ViewButton } from "./views/shared";

export const SIDE_PANEL_VIEW_TYPE = "manabi-side-panel";

export interface SidePanelDeps extends Omit<ViewDeps, "home"> {
	/** "New Manabi note…": the type picker (T5.2), wired by T7.1. */
	newNote(): void;
}

/** Opens the panel in the right sidebar, or reveals the open one. */
export function openSidePanel(workspace: Workspace): Promise<WorkspaceLeaf> {
	return workspace.ensureSideLeaf(SIDE_PANEL_VIEW_TYPE, "right", { active: true, reveal: true });
}

const ICONS: Record<KindId, string> = {
	book: "📘",
	chapter: "📄",
	vocab: "語",
	kanji: "字",
	grammar: "文",
	collection: "📝",
	note: "📝",
	exercise: "📝",
};

/** Adds of a book (PRD AC-13.6). */
const BOOK_ADDS: ReadonlyArray<readonly [KindId, string]> = [
	["chapter", "＋ Add chapter"],
	["collection", "＋ Add collection"],
	["note", "＋ Add note"],
	["vocab", "＋ Add vocab"],
];

/** One render of the active note's section. */
interface NoteSection {
	deps: SidePanelDeps;
	scope: Component;
	el: HTMLElement;
	note: NoteSummary;
	root: string;
	place: Place;
}

export class SidePanelView extends ItemView {
	navigation = false;
	private activePath: string | null = null;
	private renderScope: Component | null = null;
	private opened = false;
	private recentOpen = false;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly deps: SidePanelDeps,
	) {
		super(leaf);
	}

	getViewType(): string {
		return SIDE_PANEL_VIEW_TYPE;
	}

	getDisplayText(): string {
		return "Manabi";
	}

	getIcon(): string {
		return "languages";
	}

	async onOpen(): Promise<void> {
		this.opened = true;
		const { workspace, vault } = this.deps.app;
		this.activePath = workspace.getActiveFile()?.path ?? null;
		this.registerEvent(workspace.on("file-open", (file) => this.onFileOpen(file?.path ?? null)));
		this.registerEvent(workspace.on("active-leaf-change", (leaf) => this.onLeafChange(leaf)));
		this.registerEvent(vault.on("rename", (file, oldPath) => this.onRename(file.path, oldPath)));
		this.registerDomEvent(this.contentEl, "click", (evt) => this.onLinkClick(evt));
		const { index } = this.deps;
		if (index.state === "ready") return this.start();
		this.render();
		// not awaited: the workspace waits for onOpen, and the index may take seconds
		void index.whenReady().then(() => {
			if (this.opened) this.start();
		});
	}

	async onClose(): Promise<void> {
		this.opened = false;
	}

	/** Only Manabi notes feed the panel (the note, its place, Continue with, Recent), so other changes skip the render. */
	private start(): void {
		this.register(this.deps.index.subscribe({ kinds: [...KIND_IDS] }, () => this.render()));
		this.render();
	}

	private show(path: string | null): void {
		this.activePath = path;
		this.render();
	}

	/** `null` drops the note only once no tab shows it any more (a form becoming active keeps it). */
	private onFileOpen(path: string | null): void {
		if (path === null && this.activePath !== null && this.isShown(this.activePath)) return;
		this.show(path);
	}

	private isShown(path: string): boolean {
		return this.deps.app.workspace.getLeavesOfType("markdown").some((leaf) => leaf.view instanceof MarkdownView && leaf.view.file?.path === path);
	}

	/** A leaf showing a note brings it; this panel, a form or a sidebar keep the last note (see the header). */
	private onLeafChange(leaf: WorkspaceLeaf | null): void {
		const file = leaf?.view instanceof MarkdownView ? leaf.view.file : null;
		if (file !== null && file.path !== this.activePath) this.show(file.path);
	}

	private onRename(path: string, oldPath: string): void {
		if (this.activePath !== null && nfc(oldPath) === nfc(this.activePath)) this.show(path);
	}

	/** Internal links outside rendered markdown need their own click handling. */
	private onLinkClick(evt: MouseEvent): void {
		const link = elementOf(evt.target)?.closest("a.internal-link");
		const href = link?.getAttribute("data-href");
		if (href === null || href === undefined) return;
		evt.preventDefault();
		void this.deps.app.workspace.openLinkText(href, "", Keymap.isModEvent(evt));
	}

	private render(): void {
		if (this.renderScope !== null) this.removeChild(this.renderScope);
		const scope = this.addChild(new Component());
		this.renderScope = scope;
		this.contentEl.empty();
		const panel = this.contentEl.createDiv({ cls: "mnb-panel" });
		const ready = this.deps.index.state === "ready";
		if (ready) this.renderActiveNote(scope, panel);
		const bar = panel.createDiv({ cls: "mnb-panel-acts" });
		actionButton(scope, bar, { label: "＋ New Manabi note…", onClick: () => this.deps.newNote() });
		if (ready) this.renderRecent(scope, panel);
		else panel.createEl("p", { cls: "mnb-view-help", text: LOADING_TEXT });
	}

	/** Recent starts collapsed; once the user opens it, it stays open across re-renders. */
	private renderRecent(scope: Component, panel: HTMLElement): void {
		const recent = renderGeneral(this.deps, panel);
		if (recent === null) return;
		recent.open = this.recentOpen;
		scope.registerDomEvent(recent, "toggle", () => {
			this.recentOpen = recent.open;
		});
	}

	private renderActiveNote(scope: Component, panel: HTMLElement): void {
		if (this.activePath === null) return;
		const el = panel.createDiv({ cls: "mnb-panel-note" });
		try {
			renderNoteSection(this.deps, scope, el, this.activePath);
		} catch (error) {
			el.empty();
			renderBlockError(el, error);
		}
	}
}

// ── This note ──────────────────────────────────────────────────────────

function heading(el: HTMLElement, text: string): void {
	el.createEl("h4", { text });
}

function renderNoteSection(deps: SidePanelDeps, scope: Component, el: HTMLElement, path: string): void {
	const note = deps.index.get(path);
	if (note === undefined || note.kind === null) {
		heading(el, "This note");
		el.createEl("p", { cls: "mnb-view-help", text: "This plugin does not manage this note." });
		return;
	}
	const root = deps.settings().tagRoot;
	const section: NoteSection = { deps, scope, el, note, root, place: placeOf(deps.index, note, root) };
	heading(el, `This note · ${note.kind}`);
	const bar = el.createDiv({ cls: "mnb-panel-acts" });
	for (const b of noteActions(section)) actionButton(scope, bar, b);
	renderWhere(section);
	renderSurroundings(section);
}

function noteActions({ deps, note, place }: NoteSection): ViewButton[] {
	const { actions } = deps;
	const add = (kind: KindId, label: string, host: string | null = note.path): ViewButton => ({ label, onClick: () => actions.create(kind, host) });
	const sentence: ViewButton = { label: "＋ Add example sentence", onClick: () => actions.addExampleSentence(note.path) };
	switch (note.kind) {
		case "chapter": {
			const code = textProp(note, PROP.chapterCode);
			return [add("vocab", code === "" ? "＋ Add vocab" : `＋ Add vocab to ${code}`), add("grammar", "＋ Add grammar"), add("exercise", "＋ Add exercise")];
		}
		case "book":
			return BOOK_ADDS.map(([kind, label]) => add(kind, label));
		case "vocab":
			return [{ label: "✎ Edit vocab", onClick: () => actions.edit(note.path) }, sentence];
		case "collection":
			return [add("vocab", "＋ Add vocab", place.book?.path ?? null)];
		default:
			return [sentence];
	}
}

/** Book › chapter › this note. */
function renderWhere({ el, note, place }: NoteSection): void {
	heading(el, "Where this note belongs");
	const crumbs = el.createDiv({ cls: "mnb-panel-crumbs" });
	const row = (depth: number): HTMLElement => crumbs.createDiv({ cls: `mnb-panel-crumb mnb-panel-depth-${depth}` });
	let depth = 0;
	for (const [kind, ancestor] of [["book", place.book], ["chapter", place.chapter]] as const) {
		if (ancestor === null) continue;
		const r = row(depth++);
		r.createSpan({ text: `${ICONS[kind]} ` });
		noteLink(r, ancestor);
	}
	const self = row(depth);
	self.createSpan({ text: `${note.kind === null ? "" : ICONS[note.kind]} ` });
	self.createEl("b", { text: note.title });
	self.createSpan({ cls: "mnb-view-meta", text: " this note" });
}

function renderSurroundings(section: NoteSection): void {
	const { note, place } = section;
	if (note.kind === "chapter") {
		renderChapterNeighbours(section);
		renderMembers(section);
		return;
	}
	if (note.kind === "book") return;
	if (place.chapter !== null) renderMemberNeighbours(section, place.chapter);
	renderRelated(section);
}

function neighbourRows(list: HTMLElement, n: Neighbours): void {
	if (n.previous !== null) noteRow(list.createEl("li"), { ...n.previous, title: `← ${n.previous.title}` }, "previous");
	if (n.next !== null) noteRow(list.createEl("li"), { ...n.next, title: `${n.next.title} →` }, "next");
}

function renderChapterNeighbours({ deps, scope, el, note, place }: NoteSection): void {
	const n = chapterNeighbours(deps.index, note);
	heading(el, "Neighbours");
	const list = el.createEl("ul", { cls: "mnb-view-list" });
	neighbourRows(list, n);
	if (n.next !== null) return;
	const li = list.createEl("li");
	li.createSpan({ cls: "mnb-view-help", text: "no next chapter yet" });
	const book = place.book;
	if (book !== null) actionButton(scope, li, { label: "＋ Add", onClick: () => deps.actions.create("chapter", book.path) });
}

function renderMembers({ deps, scope, el, note, root }: NoteSection): void {
	const members = chapterMembers(deps.index, note, root);
	if (members.length === 0) return;
	heading(el, "In this chapter");
	cappedList(scope, el, members, (li, n) => noteRow(li, n, n.kind ?? ""));
}

function renderMemberNeighbours({ deps, el, note, root }: NoteSection, chapter: NoteSummary): void {
	const n = memberNeighbours(deps.index, note, chapter, root);
	if (n.previous === null && n.next === null) return;
	const code = textProp(chapter, PROP.chapterCode);
	heading(el, code === "" ? "Neighbours" : `Neighbours in ${code}`);
	neighbourRows(el.createEl("ul", { cls: "mnb-view-list" }), n);
}

function renderRelated({ deps, el, note, root }: NoteSection): void {
	const related = [...relatedKanji(deps.index, note), ...relatedCollections(deps.index, note, root)];
	if (related.length === 0) return;
	heading(el, "Related");
	const list = el.createEl("ul", { cls: "mnb-view-list" });
	for (const n of related) noteRow(list.createEl("li"), n, n.kind ?? "");
}

// ── Continue with, recent ──────────────────────────────────────────────

/** Continue with and the Recent list; returns the list's `details`, or null when there are no recent notes. */
function renderGeneral(deps: SidePanelDeps, panel: HTMLElement): HTMLDetailsElement | null {
	const overview = buildOverview(manabiNotes(deps.index), deps.settings().tagRoot);
	const code = overview.lastChapterCode;
	if (code !== null) {
		heading(panel, "Continue with");
		const line = panel.createDiv({ cls: "mnb-panel-continue" });
		const chapter = deps.index.chapterByCode(code);
		if (chapter === undefined) renderMissing(line, `chapter “${code}”`);
		else noteLink(line, chapter);
	}
	if (overview.recent.length === 0) return null;
	const recent = panel.createEl("details", { cls: "mnb-panel-recent" });
	recent.createEl("summary", { text: `Recent (${overview.recent.length})` });
	const list = recent.createEl("ul", { cls: "mnb-view-list" });
	for (const n of overview.recent) noteRow(list.createEl("li"), n, n.kind ?? "");
	return recent;
}

/**
 * Live Preview linker (SDD ADR-4; PRD AC-10.1, AC-10.3, AC-10.4): a CM6
 * ViewPlugin that draws automatic links as `Decoration.replace` widgets
 * rendering `a.internal-link`, over the visible ranges only, never on lines
 * holding a cursor, in excluded syntax nodes, in frontmatter, to the own note,
 * in source mode or while composing. The file never changes.
 *
 * It reads the linker through a facet; `registerLivePreviewLinker` swaps the
 * facet value on every `Linker.onChange` and calls `workspace.updateOptions()`,
 * the documented reconfigure path.
 *
 * Ambiguous links (spec 005, AC-2.10 parity with Reading view): the widget
 * draws `a.mnb-auto-link.mnb-ambiguous` (and the target numbers when
 * `display.numberedTargets`), and the editor routes its click, middle click,
 * hover, context menu and pointerdown to the target controller; a document
 * or viewport change hides the strip. Single-target links stay native.
 */

import { syntaxTree } from "@codemirror/language";
import { Facet, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, ViewPlugin, WidgetType, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";
import { Keymap, editorInfoField, editorLivePreviewField, type HoverParent, type Plugin, type Workspace } from "obsidian";
import {
	cursorLineRanges,
	frontmatterRange,
	includedRanges,
	linkMatches,
	syntaxNodeRanges,
	type Range,
	type SyntaxNodeSpan,
} from "../core/linker/exclude";
import type { LinkTrie, Match } from "../core/linker/trie";
import { ownWindow } from "../ui/dom";
import { sameWordTypeDisplay, typedTargets, type TypedTarget } from "../core/linker/wordType";
import { AUTO_LINK_CLASS, TARGET_NUMBERS_CLASS, createAutoLink, targetsOf } from "./autoLink";
import type { Linker, LinkerDisplay } from "./Linker";
import type { TargetController, TargetHost } from "./linker-targets";

export { AUTO_LINK_CLASS } from "./autoLink";

// ── Pure builder ────────────────────────────────────────────────────

export interface AutoLinkInput {
	/** The document, or a prefix of it reaching past the last visible range. */
	text: string;
	visibleRanges: readonly Range[];
	/** Cursors and selections; those past the end of `text` are ignored. */
	selections: readonly Range[];
	nodes: Iterable<SyntaxNodeSpan>;
	ownPath: string | null;
	trie: LinkTrie;
	/**
	 * The document's frontmatter when `text` is a prefix that may end inside
	 * it (see `documentFrontmatter`); omitted, it is read from `text`.
	 */
	frontmatter?: Range | null;
}

/** Ranges to draw as automatic links, in document order. */
export function autoLinkRanges(input: AutoLinkInput): Match[] {
	const { text } = input;
	const frontmatter = input.frontmatter === undefined ? frontmatterRange(text) : input.frontmatter;
	const selections = input.selections.filter((s) => Math.min(s.from, s.to) <= text.length);
	const excluded = [
		...includedRanges({ from: 0, to: text.length }, input.visibleRanges),
		...syntaxNodeRanges(input.nodes),
		...cursorLineRanges(text, selections),
		...(frontmatter ? [frontmatter] : []),
	];
	return linkMatches(text, input.trie, { excluded, ownPath: input.ownPath });
}

// ── Facet ───────────────────────────────────────────────────────────

/** The read side of `Linker` the editor needs. */
export type LinkerFeed = Pick<Linker, "config" | "shouldLink" | "onChange">;

export interface AutoLinkEvent {
	event: MouseEvent;
	targetEl: HTMLElement;
	linktext: string;
	sourcePath: string;
	hoverParent: HoverParent;
}

/** Fallback hover and open handlers for links inside widgets. */
export interface AutoLinkEvents {
	hover(link: AutoLinkEvent): void;
	open(link: AutoLinkEvent): void;
}

/** The controller side the editor routes ambiguous links to (`TargetController`). */
export type AmbiguousLinkEvents = Pick<TargetController, "open" | "pointerEnter" | "pointerLeave" | "contextMenu" | "pointerDown" | "hideStrip">;

export interface AmbiguousLinkRouting {
	readonly controller: AmbiguousLinkEvents;
	readonly workspace: Workspace;
}

export interface LivePreviewLinkerSource {
	readonly config: Linker["config"];
	shouldLink: Linker["shouldLink"];
	/** Null (the default) leaves hover and click to Obsidian's own delegation. */
	readonly events: AutoLinkEvents | null;
	/** Null leaves ambiguous links without click, hover and menu handling. */
	readonly targets: AmbiguousLinkRouting | null;
}

export const livePreviewLinkerFacet = Facet.define<LivePreviewLinkerSource, LivePreviewLinkerSource | null>({
	combine: (values) => values[0] ?? null,
});

// ── Widget ──────────────────────────────────────────────────────────

export class AutoLinkWidget extends WidgetType {
	constructor(
		readonly text: string,
		readonly targets: readonly TypedTarget[],
		readonly display: LinkerDisplay,
	) {
		super();
	}

	/** The primary target's path. */
	get target(): string {
		return this.targets[0]?.path ?? "";
	}

	/**
	 * Text, every target path, kind and word type, the numbers and the word
	 * type display: anything else would reuse a stale DOM (spec 006).
	 */
	eq(other: AutoLinkWidget): boolean {
		return (
			other.text === this.text &&
			other.display.numberedTargets === this.display.numberedTargets &&
			sameWordTypeDisplay(other.display.wordTypes, this.display.wordTypes) &&
			other.targets.length === this.targets.length &&
			other.targets.every((target, i) => {
				const own = this.targets[i];
				return target.path === own?.path && target.kind === own.kind && target.wordType === own.wordType;
			})
		);
	}

	/** CM6 inserts the node into the editor's own window (popouts adopt it). */
	toDOM(): HTMLElement {
		return createAutoLink(this.text, this.targets, this.display);
	}

	/** The editor handles events in the link, so the fallback handlers see them. */
	ignoreEvent(): boolean {
		return false;
	}
}

// ── View plugin ─────────────────────────────────────────────────────

interface EditorFile {
	path: string;
	size: number;
	hoverParent: HoverParent;
}

/** The note in the editor; null for an editor without a file. */
function editorFile(state: EditorState): EditorFile | null {
	const info = state.field(editorInfoField, false);
	const file = info?.file ?? null;
	return info && file ? { path: file.path, size: file.stat.size, hoverParent: info } : null;
}

function syntaxNodes(state: EditorState, ranges: readonly Range[]): SyntaxNodeSpan[] {
	const tree = syntaxTree(state);
	const nodes: SyntaxNodeSpan[] = [];
	for (const { from, to } of ranges) {
		tree.iterate({ from, to, enter: (node) => void nodes.push({ name: node.name, from: node.from, to: node.to }) });
	}
	return nodes;
}

/** First prefix length tried for the frontmatter; grows fourfold up to the whole document. */
const FRONTMATTER_PREFIX = 4096;

/**
 * `frontmatterRange` of the whole document, reading only as much of it as
 * the closing fence needs: a prefix cut at a line end, grown until the fence
 * is found or the document ends.
 */
export function documentFrontmatter(state: EditorState): Range | null {
	const { doc } = state;
	if (doc.line(1).text !== "---") return null;
	for (let end = FRONTMATTER_PREFIX; ; end *= 4) {
		const to = end >= doc.length ? doc.length : doc.lineAt(end).to;
		const range = frontmatterRange(state.sliceDoc(0, to));
		if (range !== null || to === doc.length) return range;
	}
}

function buildDecorations(view: EditorView): DecorationSet {
	const { state } = view;
	const source = state.facet(livePreviewLinkerFacet);
	if (source === null || state.field(editorLivePreviewField, false) !== true || view.compositionStarted) return Decoration.none;
	const file = editorFile(state);
	if (file === null || !source.shouldLink(file.path, file.size).link) return Decoration.none;
	const visibleRanges = view.visibleRanges;
	const last = visibleRanges[visibleRanges.length - 1];
	if (last === undefined) return Decoration.none;
	const text = state.sliceDoc(0, state.doc.lineAt(last.to).to);
	const matches = autoLinkRanges({
		text,
		visibleRanges,
		selections: state.selection.ranges,
		nodes: syntaxNodes(state, visibleRanges),
		ownPath: file.path,
		trie: source.config.trie,
		frontmatter: documentFrontmatter(state),
	});
	const { display, wordTypeOf } = source.config;
	return Decoration.set(
		matches.map((m) =>
			Decoration.replace({ widget: new AutoLinkWidget(text.slice(m.from, m.to), typedTargets(m.targets, wordTypeOf), display) }).range(m.from, m.to),
		),
	);
}

/**
 * The terms the linker would link on the line holding `pos`, cursor or not:
 * the same syntax-node and frontmatter exclusions as the drawn links
 * (show-link-targets command, spec 005 ADR-6).
 */
export function autoLinksOnLine(state: EditorState, pos: number, trie: LinkTrie, ownPath: string | null): Match[] {
	const line = state.doc.lineAt(pos);
	const range = { from: line.from, to: line.to };
	return autoLinkRanges({
		text: state.sliceDoc(0, line.to),
		visibleRanges: [range],
		selections: [],
		nodes: syntaxNodes(state, [range]),
		ownPath,
		trie,
		frontmatter: documentFrontmatter(state),
	});
}

function needsRebuild(update: ViewUpdate, wasComposing: boolean): boolean {
	const { startState, state } = update;
	return (
		update.docChanged ||
		update.viewportChanged ||
		update.selectionSet ||
		wasComposing !== update.view.compositionStarted ||
		startState.facet(livePreviewLinkerFacet) !== state.facet(livePreviewLinkerFacet) ||
		startState.field(editorLivePreviewField, false) !== state.field(editorLivePreviewField, false) ||
		startState.field(editorInfoField, false) !== state.field(editorInfoField, false) ||
		syntaxTree(startState) !== syntaxTree(state)
	);
}

/** The element holding the event target, popout-safe (see `ownWindow`). */
function elementOf(target: EventTarget | null): HTMLElement | null {
	if (typeof target !== "object" || target === null || !("win" in target)) return null;
	const node = target as Node;
	return node instanceof ownWindow(node).HTMLElement ? node : node.parentElement;
}

/** The automatic link holding the event target. */
function autoLinkOf(target: EventTarget | null): HTMLElement | null {
	return elementOf(target)?.closest<HTMLElement>(`a.${AUTO_LINK_CLASS}`) ?? null;
}

/** True when `event` hit an automatic link or one of its target numbers in an editor with a file. */
function onAutoLink(event: MouseEvent, view: EditorView): boolean {
	const hit = elementOf(event.target)?.closest(`a.${AUTO_LINK_CLASS}, .${TARGET_NUMBERS_CLASS} a`) ?? null;
	return hit !== null && editorFile(view.state) !== null;
}

/** The link event for `event` when the fallback handles it: single-target links only. */
function linkEvent(event: MouseEvent, view: EditorView): { events: AutoLinkEvents; link: AutoLinkEvent } | null {
	const events = view.state.facet(livePreviewLinkerFacet)?.events ?? null;
	const found = autoLinkOf(event.target);
	const targetEl = found !== null && targetsOf(found) === null ? found : null;
	const file = editorFile(view.state);
	const linktext = targetEl?.getAttribute("data-href") ?? null;
	if (events === null || targetEl === null || file === null || linktext === null) return null;
	return { events, link: { event, targetEl, linktext, sourcePath: file.path, hoverParent: file.hoverParent } };
}

/**
 * A press whose click the link must still be there for: the main button on
 * any automatic link, the middle button on an ambiguous one (its `auxclick`
 * opens the primary target in a new tab; native links keep Obsidian's).
 */
function pressKeepsLink(event: MouseEvent, view: EditorView): boolean {
	if (event.button === 0) return onAutoLink(event, view);
	return event.button === 1 && ambiguousHit(event, view) !== null;
}

interface AmbiguousHit {
	controller: AmbiguousLinkEvents;
	link: HTMLElement;
	host: TargetHost;
}

/** The ambiguous link `event` hit, with the controller and its host; null for anything else. */
function ambiguousHit(event: Event, view: EditorView): AmbiguousHit | null {
	const targets = view.state.facet(livePreviewLinkerFacet)?.targets ?? null;
	const link = autoLinkOf(event.target);
	const info = view.state.field(editorInfoField, false);
	const file = info?.file ?? null;
	if (targets === null || link === null || targetsOf(link) === null || !info || file === null) return null;
	const host: TargetHost = {
		workspace: targets.workspace,
		sourcePath: file.path,
		hoverParent: info,
		isComposing: () => view.compositionStarted,
		restoreFocus: () => view.focus(),
	};
	return { controller: targets.controller, link, host };
}

/** Opens the primary target of an ambiguous link; Obsidian's delegation stays out. */
function openAmbiguous(event: MouseEvent, view: EditorView): boolean {
	const hit = ambiguousHit(event, view);
	if (hit === null) return false;
	event.stopPropagation();
	hit.controller.open(hit.link, hit.host, event);
	return true;
}

class LivePreviewLinker {
	decorations: DecorationSet;
	private composing: boolean;
	private destroyed = false;

	constructor(private readonly view: EditorView) {
		this.composing = view.compositionStarted;
		this.decorations = buildDecorations(view);
	}

	update(update: ViewUpdate): void {
		if (update.docChanged || update.viewportChanged) update.state.facet(livePreviewLinkerFacet)?.targets?.controller.hideStrip();
		if (needsRebuild(update, this.composing)) this.decorations = buildDecorations(update.view);
		this.composing = update.view.compositionStarted;
	}

	/** Redraws after a composition that ended without a further transaction. */
	compositionEnded(): void {
		queueMicrotask(() => {
			if (!this.destroyed && this.composing && !this.view.compositionStarted) this.view.dispatch({});
		});
	}

	destroy(): void {
		this.destroyed = true;
	}
}

export const livePreviewLinkerPlugin = ViewPlugin.fromClass(LivePreviewLinker, {
	decorations: (plugin) => plugin.decorations,
	eventHandlers: {
		compositionend() {
			this.compositionEnded();
			return false;
		},
		mousedown(event, view) {
			if (!pressKeepsLink(event, view)) return false;
			// Keeps the cursor off the line, so the link stays to receive the click (Obsidian's or the fallback's).
			event.preventDefault();
			return true;
		},
		click(event, view) {
			if (event.button === 0 && openAmbiguous(event, view)) return true;
			const hit = event.button === 0 ? linkEvent(event, view) : null;
			if (hit === null) return false;
			event.preventDefault();
			// Obsidian's own internal-link delegation would open the note a second time.
			event.stopPropagation();
			hit.events.open(hit.link);
			return true;
		},
		auxclick(event, view) {
			return event.button === 1 && openAmbiguous(event, view);
		},
		mouseover(event, view) {
			const ambiguous = ambiguousHit(event, view);
			if (ambiguous !== null) {
				ambiguous.controller.pointerEnter(ambiguous.link, ambiguous.host);
				return true;
			}
			const hit = linkEvent(event, view);
			if (hit === null) return false;
			hit.events.hover(hit.link);
			return true;
		},
		mouseout(event, view) {
			const hit = ambiguousHit(event, view);
			const to = elementOf(event.relatedTarget);
			if (hit === null || (to !== null && hit.link.contains(to))) return false;
			hit.controller.pointerLeave(hit.link);
			return true;
		},
		contextmenu(event, view) {
			const hit = ambiguousHit(event, view);
			if (hit === null) return false;
			// Runs before Obsidian's editor menu; the controller prevents the default.
			hit.controller.contextMenu(hit.link, hit.host, event);
			return true;
		},
		pointerdown(event, view) {
			const hit = ambiguousHit(event, view);
			if (hit === null) return false;
			hit.controller.pointerDown(hit.link, hit.host, event);
			return false;
		},
	},
});

// ── Registration ────────────────────────────────────────────────────

export interface LivePreviewLinkerOptions {
	/**
	 * Also handle hover and click inside widgets with `hover-link` and
	 * `openLinkText` (default false). Off leaves them to Obsidian's own
	 * delegation of `a.internal-link`: verified live on 1.15.0 (2026-11-12,
	 * test/live/linker.test.ts), where the fallback fired a second
	 * `hover-link` next to Obsidian's (ADR-4 trade-off).
	 */
	fallbackEvents?: boolean;
	/** Handles click, hover and menu of ambiguous links (`plugin.targets`); omitted, they get none. */
	targets?: AmbiguousLinkEvents;
}

function workspaceEvents(workspace: Workspace, source: string): AutoLinkEvents {
	return {
		hover: (link) => workspace.trigger("hover-link", { ...link, source }),
		open: (link) => void workspace.openLinkText(link.linktext, link.sourcePath, Keymap.isModEvent(link.event)),
	};
}

/**
 * Adds the Live Preview linker to every Markdown editor of `plugin`: the
 * editor extension, the page-preview hover source (the plugin id) and the
 * reconfigure on every linker change. All of it is removed on unload.
 */
export function registerLivePreviewLinker(plugin: Plugin, linker: LinkerFeed, options: LivePreviewLinkerOptions = {}): void {
	const { workspace } = plugin.app;
	const hoverSource = plugin.manifest.id;
	plugin.registerHoverLinkSource(hoverSource, { display: plugin.manifest.name, defaultMod: true });
	const events = options.fallbackEvents === true ? workspaceEvents(workspace, hoverSource) : null;
	const targets = options.targets === undefined ? null : { controller: options.targets, workspace };
	const sourceOf = (config: Linker["config"]): Extension =>
		livePreviewLinkerFacet.of({ config, shouldLink: (path, size) => linker.shouldLink(path, size), events, targets });
	// Changed in place: per obsidian.d.ts `registerEditorExtension`, updateOptions()
	// applies changes to the registered array (verified live in T7.3).
	const extensions: Extension[] = [livePreviewLinkerPlugin, sourceOf(linker.config)];
	plugin.registerEditorExtension(extensions);
	plugin.register(
		linker.onChange((config) => {
			extensions[1] = sourceOf(config);
			workspace.updateOptions();
		}),
	);
}

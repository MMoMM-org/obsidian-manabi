/**
 * Reading-view linker (SDD ADR-4; PRD AC-10.1, AC-10.3): a markdown
 * post-processor that splits rendered text nodes into automatic
 * `a.internal-link` anchors, skipping code, links, math, tags, frontmatter
 * and properties, Manabi code-block views and the own note. The file never
 * changes. `registerReadingLinker` re-renders open Reading views on every
 * linker change so they pick up the new trie.
 *
 * Ambiguous links (spec 005, AC-2.10 parity with Live Preview): with a target
 * controller, every section holding `a.mnb-ambiguous` anchors gets a
 * `MarkdownRenderChild` (the hover parent of its `TargetHost`) that binds the
 * anchors' click, middle click, Enter, hover, context menu and pointerdown to
 * the controller. The listeners go with the section: a re-render drops it and
 * its child. Single-target links and the `[1|2]` numbers stay Obsidian's.
 */

import {
	type Component,
	MarkdownRenderChild,
	MarkdownView,
	type HoverParent,
	type HoverPopover,
	type MarkdownPostProcessorContext,
	type Plugin,
	type TFile,
	type Workspace,
} from "obsidian";
import { linkMatches } from "../core/linker/exclude";
import { typedTargets } from "../core/linker/wordType";
import { AMBIGUOUS_CLASS, createAutoLink, targetsOf } from "./autoLink";
import type { Linker, LinkerConfig } from "./Linker";
import type { TargetController, TargetHost } from "./linker-targets";

/** The read side of `Linker` the post-processor needs. */
export type ReadingLinkerFeed = Pick<Linker, "config" | "shouldLink" | "onChange">;

/**
 * Trailing-edge delay before open Reading views re-render after linker
 * changes, so a burst (initial indexing, bulk edits, renames) re-renders once.
 */
export const READING_RERENDER_DELAY_MS = 400;

/**
 * Rendered elements whose text is never linked (ADR-4 exclusions in the
 * Reading view), including Manabi code-block views: a `manabi-*` class or
 * Obsidian's `block-language-manabi-*` wrapper.
 */
const EXCLUDED_SELECTOR = [
	"a, code, pre, .internal-link, .external-link, .math, mjx-container, .tag, .frontmatter, .metadata-container",
	'[class^="manabi-"], [class*=" manabi-"], [class*="block-language-manabi-"]',
].join(", ");

function isExcludedElement(el: Element): boolean {
	return el.matches(EXCLUDED_SELECTOR);
}

/** Text nodes under `root` outside excluded elements, in document order. */
function linkableTextNodes(root: HTMLElement): Text[] {
	if (isExcludedElement(root)) return [];
	const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
		acceptNode: (node) => {
			if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
			return isExcludedElement(node as Element) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
		},
	});
	const out: Text[] = [];
	for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) out.push(node as Text);
	return out;
}

/** What a section is linked with: the trie, the display and the word type lookup of a `LinkerConfig`. */
export type ReadingLinkConfig = Pick<LinkerConfig, "trie" | "display" | "wordTypeOf">;

/** Replaces `node` by text and automatic links for its matches; untouched without one. */
function linkTextNode(node: Text, config: ReadingLinkConfig, ownPath: string | null): void {
	const { trie, display, wordTypeOf } = config;
	const text = node.data;
	const matches = linkMatches(text, trie, { excluded: [], ownPath });
	if (matches.length === 0) return;
	const parts: Array<string | Node> = [];
	let pos = 0;
	for (const match of matches) {
		if (match.from > pos) parts.push(text.slice(pos, match.from));
		parts.push(createAutoLink(text.slice(match.from, match.to), typedTargets(match.targets, wordTypeOf), display));
		pos = match.to;
	}
	if (pos < text.length) parts.push(text.slice(pos));
	node.replaceWith(...parts);
}

/** Links every linkable text node of a rendered section, coloured by word type; `ownPath` is never linked to. */
export function linkReadingSection(el: HTMLElement, config: ReadingLinkConfig, ownPath: string | null): void {
	for (const node of linkableTextNodes(el)) linkTextNode(node, config, ownPath);
}

/** The controller side the Reading view routes ambiguous links to (`TargetController`). */
export type ReadingTargetEvents = Pick<TargetController, "open" | "pointerEnter" | "pointerLeave" | "contextMenu" | "pointerDown" | "showMenuAt">;

export interface ReadingLinkerOptions {
	/** Handles click, hover and menu of ambiguous links (`plugin.targets`); omitted, they get none. */
	targets?: ReadingTargetEvents;
}

/** Owns a section's ambiguous-link listeners; the hover parent of its `TargetHost`. */
class AmbiguousLinksChild extends MarkdownRenderChild implements HoverParent {
	hoverPopover: HoverPopover | null = null;
}

function isNode(target: EventTarget | null): target is Node {
	return target !== null && "nodeType" in target;
}

/**
 * A context menu from Shift+F10 or the Menu key: no touch or pen, and no
 * mouse position (0, 0), where `showAtMouseEvent` would put the menu in the
 * window corner.
 */
function isKeyboardContextMenu(event: MouseEvent): boolean {
	const type = (event as Partial<PointerEvent>).pointerType;
	return type !== "touch" && type !== "pen" && event.clientX === 0 && event.clientY === 0;
}

function bindAmbiguousLink(child: Component, link: HTMLElement, controller: ReadingTargetEvents, host: TargetHost): void {
	const open = (event: MouseEvent | KeyboardEvent): void => {
		// Obsidian's own link delegation would open the note a second time.
		event.stopPropagation();
		controller.open(link, host, event);
	};
	child.registerDomEvent(link, "click", (event) => {
		if (event.button === 0) open(event);
	});
	child.registerDomEvent(link, "auxclick", (event) => {
		if (event.button === 1) open(event);
	});
	child.registerDomEvent(link, "keydown", (event) => {
		if (event.key === "Enter" && !event.isComposing) open(event);
	});
	child.registerDomEvent(link, "mouseover", () => controller.pointerEnter(link, host));
	child.registerDomEvent(link, "mouseout", (event) => {
		if (isNode(event.relatedTarget) && link.contains(event.relatedTarget)) return;
		controller.pointerLeave(link);
	});
	child.registerDomEvent(link, "contextmenu", (event) => {
		const targets = targetsOf(link);
		if (targets === null || !isKeyboardContextMenu(event)) {
			controller.contextMenu(link, host, event);
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const rect = link.getBoundingClientRect();
		const restoreFocus = (): void => link.focus({ preventScroll: true });
		controller.showMenuAt(targets, { ...host, restoreFocus }, { x: rect.left, y: rect.bottom, doc: link.doc });
	});
	child.registerDomEvent(link, "pointerdown", (event) => controller.pointerDown(link, host, event));
}

/** Binds the ambiguous anchors of a linked section to `controller`; a section without one gets no child. */
function bindAmbiguousLinks(el: HTMLElement, ctx: MarkdownPostProcessorContext, controller: ReadingTargetEvents, workspace: Workspace): void {
	const links = [...el.querySelectorAll<HTMLElement>(`a.${AMBIGUOUS_CLASS}`)].filter((link) => targetsOf(link) !== null);
	if (links.length === 0) return;
	const child = new AmbiguousLinksChild(el);
	ctx.addChild(child);
	const host: TargetHost = { workspace, sourcePath: ctx.sourcePath, hoverParent: child };
	for (const link of links) bindAmbiguousLink(child, link, controller, host);
}

/** Re-renders every open Reading view; editing views have their own linker. */
function rerenderReadingViews(plugin: Plugin): void {
	plugin.app.workspace.iterateAllLeaves((leaf) => {
		const view = leaf.view;
		if (view instanceof MarkdownView && view.getMode() === "preview") view.previewMode.rerender(true);
	});
}

/**
 * Adds the Reading-view linker to `plugin`: the post-processor and one
 * re-render of open Reading views `READING_RERENDER_DELAY_MS` after the last
 * of a burst of linker changes (trie or display). Both, a pending re-render
 * included, are removed on unload. With `options.targets` each section binds
 * its ambiguous links; those listeners live as long as the section.
 */
export function registerReadingLinker(plugin: Plugin, linker: ReadingLinkerFeed, options: ReadingLinkerOptions = {}): void {
	const { vault, workspace } = plugin.app;
	const { targets } = options;
	plugin.registerMarkdownPostProcessor((el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
		const file: TFile | null = vault.getFileByPath(ctx.sourcePath);
		if (file === null || !linker.shouldLink(file.path, file.stat.size).link) return;
		linkReadingSection(el, linker.config, file.path);
		if (targets !== undefined) bindAmbiguousLinks(el, ctx, targets, workspace);
	});
	let timer: number | null = null;
	const flush = (): void => {
		timer = null;
		rerenderReadingViews(plugin);
	};
	plugin.register(
		linker.onChange(() => {
			if (timer !== null) window.clearTimeout(timer);
			timer = window.setTimeout(flush, READING_RERENDER_DELAY_MS);
		}),
	);
	plugin.register(() => {
		if (timer !== null) window.clearTimeout(timer);
		timer = null;
	});
}

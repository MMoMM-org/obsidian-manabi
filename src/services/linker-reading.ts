/**
 * Reading-view linker (SDD ADR-4; PRD AC-10.1, AC-10.3): a markdown
 * post-processor that splits rendered text nodes into automatic
 * `a.internal-link` anchors, skipping code, links, math, tags, frontmatter
 * and properties, Manabi code-block views and the own note. The file never
 * changes. `registerReadingLinker` re-renders open Reading views on every
 * linker change so they pick up the new trie.
 */

import { MarkdownView, type MarkdownPostProcessorContext, type Plugin, type TFile } from "obsidian";
import { linkMatches } from "../core/linker/exclude";
import type { LinkTrie } from "../core/linker/trie";
import { createAutoLink } from "./autoLink";
import type { Linker, LinkerDisplay } from "./Linker";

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

/** Replaces `node` by text and automatic links for its matches; untouched without one. */
function linkTextNode(node: Text, trie: LinkTrie, ownPath: string | null, display: LinkerDisplay): void {
	const text = node.data;
	const matches = linkMatches(text, trie, { excluded: [], ownPath });
	if (matches.length === 0) return;
	const parts: Array<string | Node> = [];
	let pos = 0;
	for (const match of matches) {
		if (match.from > pos) parts.push(text.slice(pos, match.from));
		parts.push(createAutoLink(text.slice(match.from, match.to), match.targets, display));
		pos = match.to;
	}
	if (pos < text.length) parts.push(text.slice(pos));
	node.replaceWith(...parts);
}

/** Links every linkable text node of a rendered section; `ownPath` is never linked to. */
export function linkReadingSection(el: HTMLElement, trie: LinkTrie, ownPath: string | null, display: LinkerDisplay): void {
	for (const node of linkableTextNodes(el)) linkTextNode(node, trie, ownPath, display);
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
 * of a burst of linker changes. All of it, a pending re-render included, is
 * removed on unload.
 */
export function registerReadingLinker(plugin: Plugin, linker: ReadingLinkerFeed): void {
	const { vault } = plugin.app;
	plugin.registerMarkdownPostProcessor((el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
		const file: TFile | null = vault.getFileByPath(ctx.sourcePath);
		if (file === null || !linker.shouldLink(file.path, file.stat.size).link) return;
		linkReadingSection(el, linker.config.trie, file.path, linker.config.display);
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

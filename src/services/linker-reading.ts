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
import type { Linker } from "./Linker";

/** The read side of `Linker` the post-processor needs. */
export type ReadingLinkerFeed = Pick<Linker, "config" | "shouldLink" | "onChange">;

/** Rendered elements whose text is never linked (ADR-4 exclusions in the Reading view). */
const EXCLUDED_SELECTOR = "a, code, pre, .internal-link, .external-link, .math, mjx-container, .tag, .frontmatter, .metadata-container";

/** Manabi code-block views: Obsidian wraps them in `block-language-manabi-*`. */
const MANABI_CLASS_PREFIXES = ["manabi-", "block-language-manabi-"];

function isExcludedElement(el: Element): boolean {
	if (el.matches(EXCLUDED_SELECTOR)) return true;
	for (const cls of Array.from(el.classList)) {
		if (MANABI_CLASS_PREFIXES.some((prefix) => cls.startsWith(prefix))) return true;
	}
	return false;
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
function linkTextNode(node: Text, trie: LinkTrie, ownPath: string | null): void {
	const text = node.data;
	const matches = linkMatches(text, trie, { excluded: [], ownPath });
	if (matches.length === 0) return;
	const parts: Array<string | Node> = [];
	let pos = 0;
	for (const match of matches) {
		if (match.from > pos) parts.push(text.slice(pos, match.from));
		parts.push(createAutoLink(text.slice(match.from, match.to), match.target));
		pos = match.to;
	}
	if (pos < text.length) parts.push(text.slice(pos));
	node.replaceWith(...parts);
}

/** Links every linkable text node of a rendered section; `ownPath` is never linked to. */
export function linkReadingSection(el: HTMLElement, trie: LinkTrie, ownPath: string | null): void {
	for (const node of linkableTextNodes(el)) linkTextNode(node, trie, ownPath);
}

/** Re-renders every open Reading view; editing views have their own linker. */
function rerenderReadingViews(plugin: Plugin): void {
	plugin.app.workspace.iterateAllLeaves((leaf) => {
		const view = leaf.view;
		if (view instanceof MarkdownView && view.getMode() === "preview") view.previewMode.rerender(true);
	});
}

/**
 * Adds the Reading-view linker to `plugin`: the post-processor and the
 * re-render of open Reading views on every linker change. Both are removed
 * on unload.
 */
export function registerReadingLinker(plugin: Plugin, linker: ReadingLinkerFeed): void {
	const { vault } = plugin.app;
	plugin.registerMarkdownPostProcessor((el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
		const file: TFile | null = vault.getFileByPath(ctx.sourcePath);
		if (file === null || !linker.shouldLink(file.path, file.stat.size).link) return;
		linkReadingSection(el, linker.config.trie, file.path);
	});
	plugin.register(linker.onChange(() => rerenderReadingViews(plugin)));
}

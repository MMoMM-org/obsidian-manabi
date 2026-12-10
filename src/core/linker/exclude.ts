/**
 * Linker range exclusion (SDD ADR-4, PRD AC-10.3): never link inside excluded
 * syntax nodes, on lines holding a cursor, in frontmatter, or to the note
 * being viewed. Offsets are document offsets; ranges are half-open.
 */

import { scan, type LinkTrie, type Match } from "./trie";

export interface Range {
	from: number;
	to: number;
}

export interface SyntaxNodeSpan extends Range {
	name: string;
}

/**
 * Substrings of CM6 syntax-node names that are never linked: code, links and
 * URLs, embeds, frontmatter, comments, math, tags and HTML. Names beyond
 * Virtual Linker's list are unverified (ADR-4 trade-offs).
 */
export const EXCLUDED_NODE_PATTERNS: readonly string[] = [
	"code",
	"link",
	"url",
	"embed",
	"frontmatter",
	"comment",
	"math",
	"hashtag",
	"html",
];

const FENCE = "---";

export function isExcludedNode(name: string, patterns: readonly string[] = EXCLUDED_NODE_PATTERNS): boolean {
	return patterns.some((pattern) => name.includes(pattern));
}

export function syntaxNodeRanges(
	nodes: Iterable<SyntaxNodeSpan>,
	patterns: readonly string[] = EXCLUDED_NODE_PATTERNS,
): Range[] {
	const out: Range[] = [];
	for (const node of nodes) if (isExcludedNode(node.name, patterns)) out.push({ from: node.from, to: node.to });
	return out;
}

function lineStart(text: string, pos: number): number {
	return pos === 0 ? 0 : text.lastIndexOf("\n", pos - 1) + 1;
}

/** End of the line holding `pos`, before its `\n` or `\r\n`. */
function lineEnd(text: string, pos: number): number {
	const nl = text.indexOf("\n", pos);
	if (nl === -1) return text.length;
	return text[nl - 1] === "\r" ? nl - 1 : nl;
}

/** Every line touched by a cursor or selection (`from`/`to` in either order). */
export function cursorLineRanges(text: string, selections: readonly Range[]): Range[] {
	return selections.map((s) => ({
		from: lineStart(text, Math.min(s.from, s.to)),
		to: lineEnd(text, Math.max(s.from, s.to)),
	}));
}

/** The frontmatter block from its opening `---` to the end of its closing `---` line. */
export function frontmatterRange(text: string): Range | null {
	if (lineEnd(text, 0) !== FENCE.length || !text.startsWith(FENCE)) return null;
	let pos = text.indexOf("\n") + 1;
	while (pos > 0 && pos <= text.length) {
		const end = lineEnd(text, pos);
		if (text.slice(pos, end) === FENCE) return { from: 0, to: end };
		pos = text.indexOf("\n", pos) + 1;
	}
	return null;
}

/** `span` minus the union of `excluded`, in order; zero-width exclusions are ignored. */
export function includedRanges(span: Range, excluded: readonly Range[]): Range[] {
	const sorted = excluded.filter((r) => r.to > r.from).sort((a, b) => a.from - b.from);
	const out: Range[] = [];
	let pos = span.from;
	for (const range of sorted) {
		const from = Math.max(range.from, span.from);
		const to = Math.min(range.to, span.to);
		if (to <= pos) continue;
		if (from > pos) out.push({ from: pos, to: Math.min(from, span.to) });
		pos = Math.max(pos, to);
	}
	if (pos < span.to) out.push({ from: pos, to: span.to });
	return out;
}

export interface LinkContext {
	excluded: readonly Range[];
	/** Path of the note being viewed; it is removed from every target list. */
	ownPath: string | null;
}

/**
 * Longest matches in the included parts of `text`, never targeting the own
 * note: the own note leaves the ranked targets and the next owner becomes the
 * primary; a match only the own note owns is dropped, and no shorter key is
 * retried in its place (spec 005 "Own-note fallback").
 */
export function linkMatches(text: string, trie: LinkTrie, ctx: LinkContext): Match[] {
	const out: Match[] = [];
	for (const part of includedRanges({ from: 0, to: text.length }, ctx.excluded)) {
		for (const match of scan(text.slice(part.from, part.to), trie, part.from)) {
			const targets = ctx.ownPath === null ? match.targets : match.targets.filter((t) => t.path !== ctx.ownPath);
			const primary = targets[0];
			if (primary === undefined) continue;
			out.push({ from: match.from, to: match.to, target: primary.path, targets });
		}
	}
	return out;
}

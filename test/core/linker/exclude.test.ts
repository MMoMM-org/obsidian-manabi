/**
 * Linker range exclusion: syntax nodes, cursor lines, frontmatter, own note
 * (SDD ADR-4, PRD AC-10.3).
 */

import { describe, expect, it } from "vitest";
import {
	cursorLineRanges,
	EXCLUDED_NODE_PATTERNS,
	frontmatterRange,
	includedRanges,
	isExcludedNode,
	linkMatches,
	syntaxNodeRanges,
} from "../../../src/core/linker/exclude";
import { buildTrie, type LinkTrie } from "../../../src/core/linker/trie";

const OWN = "物.md";

function trie(): LinkTrie {
	return buildTrie([
		{ path: "食べる.md", kind: "vocab", terms: [{ key: "食べる", source: "title" }, { key: "食べ", source: "alias" }] },
		{ path: "食べ物.md", kind: "vocab", terms: [{ key: "食べ物", source: "title" }] },
		{ path: OWN, kind: "vocab", terms: [{ key: "物", source: "title" }] },
	]);
}

function linked(text: string, excluded: Array<{ from: number; to: number }>, ownPath: string | null = null): string[] {
	return linkMatches(text, trie(), { excluded, ownPath }).map((m) => text.slice(m.from, m.to));
}

describe("isExcludedNode", () => {
	it.each([
		"hmd-codeblock",
		"inline-code",
		"formatting_formatting-code_inline-code",
		"hmd-internal-link",
		"link",
		"url",
		"hmd-frontmatter",
		"comment",
		"math",
		"hashtag_hashtag-end",
		"html",
		"hmd-embed",
	])("AC-10.3 excludes syntax node %s by substring", (name) => {
		expect(isExcludedNode(name)).toBe(true);
	});

	it.each(["Document", "strong", "em", "header_header-1", "list-1", "quote"])("keeps prose node %s", (name) => {
		expect(isExcludedNode(name)).toBe(false);
	});

	it("accepts a custom pattern list", () => {
		expect(isExcludedNode("strong", ["str"])).toBe(true);
		expect(isExcludedNode("inline-code", [])).toBe(false);
	});

	it("ships a non-empty default list", () => {
		expect(EXCLUDED_NODE_PATTERNS.length).toBeGreaterThan(0);
	});
});

describe("syntaxNodeRanges", () => {
	it("AC-10.3 keeps only ranges of excluded nodes", () => {
		const nodes = [
			{ name: "strong", from: 0, to: 4 },
			{ name: "inline-code", from: 5, to: 9 },
			{ name: "hmd-internal-link", from: 12, to: 20 },
		];
		expect(syntaxNodeRanges(nodes)).toEqual([
			{ from: 5, to: 9 },
			{ from: 12, to: 20 },
		]);
	});
});

describe("cursorLineRanges", () => {
	const text = "ab\ncd\nef";

	it.each([
		["cursor at a line start", [{ from: 3, to: 3 }], [{ from: 3, to: 5 }]],
		["cursor at a line end", [{ from: 5, to: 5 }], [{ from: 3, to: 5 }]],
		["cursor on the first line", [{ from: 0, to: 0 }], [{ from: 0, to: 2 }]],
		["cursor on the last line", [{ from: 8, to: 8 }], [{ from: 6, to: 8 }]],
		["selection over two lines", [{ from: 1, to: 4 }], [{ from: 0, to: 5 }]],
		["reversed selection", [{ from: 4, to: 1 }], [{ from: 0, to: 5 }]],
		["two cursors", [{ from: 0, to: 0 }, { from: 7, to: 7 }], [{ from: 0, to: 2 }, { from: 6, to: 8 }]],
		["no cursor", [], []],
	])("AC-10.3 %s", (_name, selections, expected) => {
		expect(cursorLineRanges(text, selections)).toEqual(expected);
	});

	it("a cursor at 0 before a leading newline holds the empty first line", () => {
		expect(cursorLineRanges("\nab", [{ from: 0, to: 0 }])).toEqual([{ from: 0, to: 0 }]);
	});

	it("handles CRLF line ends", () => {
		expect(cursorLineRanges("ab\r\ncd", [{ from: 1, to: 1 }])).toEqual([{ from: 0, to: 2 }]);
	});
});

describe("frontmatterRange", () => {
	it.each([
		["LF frontmatter", "---\na: 1\n---\nbody", { from: 0, to: 12 }],
		["CRLF frontmatter", "---\r\na: 1\r\n---\r\nbody", { from: 0, to: 14 }],
		["empty frontmatter", "---\n---\n", { from: 0, to: 7 }],
		["closing fence at end of file", "---\na: 1\n---", { from: 0, to: 12 }],
	])("AC-10.3 finds %s", (_name, text, expected) => {
		expect(frontmatterRange(text)).toEqual(expected);
	});

	it.each([
		["no opening fence", "body\n---\n"],
		["opening fence not at offset 0", "\n---\na\n---\n"],
		["unclosed frontmatter", "---\na: 1\n"],
		["opening line with more than dashes", "----\na\n---\n"],
		["closing line with more than dashes", "---\na\n---x\n"],
		["empty text", ""],
	])("returns null for %s", (_name, text) => {
		expect(frontmatterRange(text)).toBeNull();
	});
});

describe("includedRanges", () => {
	it.each([
		["no exclusions", [], [{ from: 0, to: 10 }]],
		["one inner exclusion", [{ from: 3, to: 5 }], [{ from: 0, to: 3 }, { from: 5, to: 10 }]],
		["unsorted and overlapping", [{ from: 6, to: 8 }, { from: 2, to: 4 }, { from: 3, to: 7 }], [{ from: 0, to: 2 }, { from: 8, to: 10 }]],
		["touching exclusions merge", [{ from: 2, to: 4 }, { from: 4, to: 6 }], [{ from: 0, to: 2 }, { from: 6, to: 10 }]],
		["exclusions at both edges", [{ from: 0, to: 2 }, { from: 8, to: 10 }], [{ from: 2, to: 8 }]],
		["exclusion beyond the span", [{ from: -5, to: 1 }, { from: 9, to: 20 }], [{ from: 1, to: 9 }]],
		["everything excluded", [{ from: 0, to: 10 }], []],
		["exclusion outside the span", [{ from: 20, to: 30 }], [{ from: 0, to: 10 }]],
		["zero-width exclusion does not split", [{ from: 5, to: 5 }], [{ from: 0, to: 10 }]],
	])("%s", (_name, excluded, expected) => {
		expect(includedRanges({ from: 0, to: 10 }, excluded)).toEqual(expected);
	});
});

describe("linkMatches", () => {
	it("links the whole text when nothing is excluded", () => {
		expect(linked("食べ物を食べた", [])).toEqual(["食べ物", "食べ"]);
	});

	it("AC-10.3 does not link inside an excluded range", () => {
		const text = "食べ物 `食べ物` 食べた";
		expect(linked(text, [{ from: 4, to: 9 }])).toEqual(["食べ物", "食べ"]);
	});

	it("AC-10.3 an exclusion cuts a key so the remaining prefix still matches", () => {
		// 食べ|物 with 物 excluded: 食べ links, 物 does not.
		expect(linked("食べ物", [{ from: 2, to: 3 }])).toEqual(["食べ"]);
	});

	it("AC-10.3 does not link to the note being viewed", () => {
		expect(linked("物と食べ物", [], OWN)).toEqual(["食べ物"]);
	});

	it("AC-10.3 does not link frontmatter or cursor lines", () => {
		const text = "---\ntitle: 物\n---\n物\n食べ物\n";
		const fm = frontmatterRange(text);
		const excluded = [...(fm ? [fm] : []), ...cursorLineRanges(text, [{ from: 17, to: 17 }])];
		expect(linked(text, excluded)).toEqual(["食べ物"]);
	});

	it("reports document offsets", () => {
		expect(linkMatches("xx物", trie(), { excluded: [{ from: 0, to: 1 }], ownPath: null })).toEqual([
			{ from: 2, to: 3, target: OWN, targets: [{ path: OWN, kind: "vocab" }] },
		]);
	});
});

// Spec 005 own-note fallback (AC-3.1 to AC-3.4, PRD F3): the own note leaves
// the target list; the match drops only when no other owner remains.
describe("linkMatches own-note fallback", () => {
	const SAN = "Vocab/さん.md";
	const HONORIFIC = "Grammar/〜さん.md";
	const MOUNTAIN = "Kanji/山.md";

	function sanTrie(withHonorific: boolean): LinkTrie {
		return buildTrie([
			{ path: SAN, kind: "vocab", terms: [{ key: "さん", source: "title" }] },
			...(withHonorific ? [{ path: HONORIFIC, kind: "grammar" as const, terms: [{ key: "さん", source: "alias" as const }] }] : []),
			{ path: MOUNTAIN, kind: "kanji", terms: [{ key: "山", source: "title" }, { key: "さん", source: "alias" }] },
		]);
	}

	it("links to the next owner when the own note owns the term", () => {
		const [m, ...rest] = linkMatches("田中さん", sanTrie(false), { excluded: [], ownPath: SAN });
		expect(rest).toEqual([]);
		expect(m).toEqual({ from: 2, to: 4, target: MOUNTAIN, targets: [{ path: MOUNTAIN, kind: "kanji" }] });
	});

	it("keeps the remaining owners ranked when two are left", () => {
		const [m] = linkMatches("田中さん", sanTrie(true), { excluded: [], ownPath: SAN });
		expect(m).toEqual({
			from: 2,
			to: 4,
			target: HONORIFIC,
			targets: [
				{ path: HONORIFIC, kind: "grammar" },
				{ path: MOUNTAIN, kind: "kanji" },
			],
		});
	});

	it("drops a longest match only the own note owns and does not retry a shorter key", () => {
		expect(linked("食べ物", [], "食べ物.md")).toEqual([]);
	});

	it("leaves the targets of a foreign note unchanged", () => {
		const [m] = linkMatches("田中さん", sanTrie(false), { excluded: [], ownPath: "Notes/x.md" });
		expect(m).toEqual({
			from: 2,
			to: 4,
			target: SAN,
			targets: [
				{ path: SAN, kind: "vocab" },
				{ path: MOUNTAIN, kind: "kanji" },
			],
		});
	});

	it("keeps every target without an own note", () => {
		const [m] = linkMatches("田中さん", sanTrie(true), { excluded: [], ownPath: null });
		expect(m!.targets.map((t) => t.path)).toEqual([SAN, HONORIFIC, MOUNTAIN]);
		expect(m!.target).toBe(SAN);
	});
});

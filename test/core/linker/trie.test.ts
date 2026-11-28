/**
 * Linker trie: build, per-note patch, longest-match scan
 * (SDD Implementation Examples "Longest-match linking", ADR-4).
 */

import { describe, expect, it } from "vitest";
import { buildTrie, foldChar, LinkTrie, scan, type NoteTerms } from "../../../src/core/linker/trie";

const TABERU = "食べる.md";
const TABEMONO = "食べ物.md";
const MONO = "物.md";

function tracedTrie(): LinkTrie {
	return buildTrie([
		{ path: TABERU, terms: [{ key: "食べる", source: "title" }, { key: "食べ", source: "alias" }] },
		{ path: TABEMONO, terms: [{ key: "食べ物", source: "title" }] },
		{ path: MONO, terms: [{ key: "物", source: "title" }] },
	]);
}

function targets(trie: LinkTrie, text: string): string[] {
	return scan(text, trie).map((m) => text.slice(m.from, m.to));
}

describe("scan", () => {
	it("AC-10.2 traces 食べ物を食べた to [食べ物, 食べ] with the longest match winning", () => {
		expect(scan("食べ物を食べた", tracedTrie())).toEqual([
			{ from: 0, to: 3, target: TABEMONO },
			{ from: 4, to: 6, target: TABERU },
		]);
	});

	it("AC-10.2 matches inside words", () => {
		expect(targets(tracedTrie(), "お食べ物です")).toEqual(["食べ物"]);
	});

	it("offsets results by `from`", () => {
		expect(scan("を物", tracedTrie(), 100)).toEqual([{ from: 101, to: 102, target: MONO }]);
	});

	it("resumes after a match instead of linking overlapping keys", () => {
		const trie = buildTrie([
			{ path: "ab.md", terms: [{ key: "ab", source: "title" }] },
			{ path: "bc.md", terms: [{ key: "bc", source: "title" }] },
		]);
		expect(scan("abc", trie)).toEqual([{ from: 0, to: 2, target: "ab.md" }]);
	});

	it("falls back to the last hit when a longer prefix dead-ends", () => {
		const trie = buildTrie([
			{ path: "a.md", terms: [{ key: "a", source: "title" }] },
			{ path: "abcd.md", terms: [{ key: "abcd", source: "title" }] },
		]);
		expect(scan("abcx", trie)).toEqual([{ from: 0, to: 1, target: "a.md" }]);
	});

	it("returns nothing for empty text or an empty trie", () => {
		expect(scan("", tracedTrie())).toEqual([]);
		expect(scan("食べ物", new LinkTrie())).toEqual([]);
	});

	it.each([
		["Latin keys match case-insensitively", "Genki", "I like GENKI books", [7, 12]],
		["keys are trimmed", "  物 ", "物", [0, 1]],
		["full-width Latin folds case outside the fast paths", "ＧＥ", "xｇｅ", [1, 3]],
		["NFD keys match NFC text", "\u304B\u3099", "\u304C\u3063\u3053\u3046", [0, 1]],
	])("%s", (_name, key, text, [from, to]) => {
		const trie = buildTrie([{ path: "x.md", terms: [{ key, source: "title" }] }]);
		expect(scan(text, trie)).toEqual([{ from, to, target: "x.md" }]);
	});

	describe("okurigana marks (#27)", () => {
		const reading = (): LinkTrie => buildTrie([{ path: TABERU, terms: [{ key: "たべる", source: "alias" }] }]);

		it.each([
			["an okurigana dot", "| た.べる | to eat |", [2, 6]],
			["an affix dash", "た-べる", [0, 4]],
		])("skips %s between kana; the match spans the original text", (_name, text, [from, to]) => {
			expect(scan(text, reading())).toEqual([{ from, to, target: TABERU }]);
		});

		it("keeps a mark that is part of the key", () => {
			const trie = buildTrie([{ path: "x.md", terms: [{ key: "た.べる", source: "title" }] }]);
			expect(scan("た.べる", trie)).toEqual([{ from: 0, to: 4, target: "x.md" }]);
		});

		it.each([
			["before the first kana", ".たべる", [1, 4]],
			["after the last kana", "たべる.", [0, 3]],
		])("does not take a mark %s into the match", (_name, text, [from, to]) => {
			expect(scan(text, reading())).toEqual([{ from, to, target: TABERU }]);
		});

		it.each([
			["next to Latin letters", "ab.c", "abc"],
			["next to kanji", "食.物", "食物"],
			["doubled", "た..べる", "たべる"],
			["other punctuation", "た。べる", "たべる"],
		])("does not skip a mark %s", (_name, text, key) => {
			const trie = buildTrie([{ path: "x.md", terms: [{ key, source: "title" }] }]);
			expect(scan(text, trie)).toEqual([]);
		});
	});

	it("ignores keys that are empty after normalisation", () => {
		const trie = buildTrie([{ path: "x.md", terms: [{ key: "   ", source: "alias" }] }]);
		expect(trie.keyCount).toBe(0);
		expect(scan("   ", trie)).toEqual([]);
	});
});

describe("foldChar", () => {
	it.each([
		["Latin upper case", "A", "a"],
		["kana unchanged", "カ", "カ"],
		["full-width Latin unchanged in width", "Ａ", "ａ"],
		["singleton NFC mapping (Angstrom sign), then lowercase", "\u212B", "\u00E5"],
		["a fold that would change length is skipped", "\u0130", "\u0130"],
	])("%s", (_name, ch, folded) => {
		expect(foldChar(ch)).toBe(folded);
		expect(foldChar(ch)).toHaveLength(1);
	});
});

describe("equal keys", () => {
	const both = (a: NoteTerms, b: NoteTerms): string | undefined => scan("食べ", buildTrie([a, b]))[0]?.target;

	it.each([
		["exact title beats alias regardless of path", { path: "z.md", source: "title" }, { path: "a.md", source: "alias" }, "z.md"],
		["two aliases resolve by path", { path: "b.md", source: "alias" }, { path: "a.md", source: "alias" }, "a.md"],
		["two titles resolve by path", { path: "b.md", source: "title" }, { path: "a.md", source: "title" }, "a.md"],
	] as const)("%s", (_name, a, b, winner) => {
		const terms = (o: { path: string; source: "title" | "alias" }): NoteTerms => ({
			path: o.path,
			terms: [{ key: "食べ", source: o.source }],
		});
		expect(both(terms(a), terms(b))).toBe(winner);
		expect(both(terms(b), terms(a))).toBe(winner);
	});

	it("a note holding a key as title and alias counts as title", () => {
		const trie = buildTrie([
			{ path: "a.md", terms: [{ key: "食べ", source: "alias" }] },
			{ path: "z.md", terms: [{ key: "食べ", source: "alias" }, { key: "食べ", source: "title" }] },
		]);
		expect(scan("食べ", trie)[0]?.target).toBe("z.md");
	});
});

describe("patch", () => {
	it("adds a note without touching other keys", () => {
		const trie = tracedTrie();
		trie.setNote("た.md", [{ key: "た", source: "title" }]);
		expect(scan("食べ物を食べた", trie).map((m) => m.target)).toEqual([TABEMONO, TABERU, "た.md"]);
	});

	it("replaces a note's previous terms", () => {
		const trie = tracedTrie();
		trie.setNote(TABERU, [{ key: "食べる", source: "title" }]);
		expect(scan("食べた", trie)).toEqual([]);
		expect(scan("食べる", trie)).toEqual([{ from: 0, to: 3, target: TABERU }]);
	});

	it("removes a note and prunes its nodes", () => {
		const trie = tracedTrie();
		const before = trie.nodeCount;
		trie.setNote("新しい.md", [{ key: "新しい", source: "title" }]);
		expect(trie.nodeCount).toBe(before + 3);
		trie.removeNote("新しい.md");
		expect(trie.nodeCount).toBe(before);
		expect(scan("新しい", trie)).toEqual([]);
	});

	it("keeps shared prefixes when one owner is removed", () => {
		const trie = tracedTrie();
		trie.removeNote(TABEMONO);
		expect(scan("食べ物", trie)).toEqual([
			{ from: 0, to: 2, target: TABERU },
			{ from: 2, to: 3, target: MONO },
		]);
	});

	it("re-resolves the winner of a key with three owners after each patch", () => {
		const trie = buildTrie([
			{ path: "b.md", terms: [{ key: "食べ", source: "alias" }] },
			{ path: "m.md", terms: [{ key: "食べ", source: "title" }] },
			{ path: "a.md", terms: [{ key: "食べ", source: "alias" }] },
		]);
		const winner = (): string | undefined => scan("食べ", trie)[0]?.target;
		expect(winner()).toBe("m.md");
		trie.removeNote("m.md");
		expect(winner()).toBe("a.md");
		trie.removeNote("a.md");
		expect(winner()).toBe("b.md");
		trie.setNote("0.md", [{ key: "食べ", source: "alias" }]);
		expect(winner()).toBe("0.md");
		expect(trie.keyCount).toBe(1);
	});

	it("falls back to the next owner of an equal key", () => {
		const trie = buildTrie([
			{ path: "a.md", terms: [{ key: "食べ", source: "alias" }] },
			{ path: "b.md", terms: [{ key: "食べ", source: "alias" }] },
		]);
		trie.removeNote("a.md");
		expect(scan("食べ", trie)[0]?.target).toBe("b.md");
		expect(trie.keyCount).toBe(1);
	});

	it("removing an unknown note is a no-op", () => {
		const trie = tracedTrie();
		const nodes = trie.nodeCount;
		trie.removeNote("nope.md");
		expect(trie.nodeCount).toBe(nodes);
	});

	it("adds and removes children of a wide node", () => {
		const letters = "abcdefghijklmnopqrstuvwxyz".split("");
		const trie = buildTrie(letters.map((c) => ({ path: `${c}.md`, terms: [{ key: `x${c}`, source: "title" as const }] })));
		expect(scan("xq xz", trie).map((m) => m.target)).toEqual(["q.md", "z.md"]);
		for (const c of letters) trie.removeNote(`${c}.md`);
		expect(trie.nodeCount).toBe(1);
		expect(scan("xq", trie)).toEqual([]);
	});

	it("counts distinct keys", () => {
		expect(tracedTrie().keyCount).toBe(4);
	});

	it("an empty term list removes the note", () => {
		const trie = tracedTrie();
		trie.setNote(MONO, []);
		expect(scan("物", trie)).toEqual([]);
	});
});

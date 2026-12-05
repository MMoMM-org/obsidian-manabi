/**
 * Linker trie: build, per-note patch, longest-match scan
 * (SDD Implementation Examples "Longest-match linking", ADR-4).
 */

import { describe, expect, it } from "vitest";
import { buildTrie, foldChar, LINK_KIND_IDS, LinkTrie, scan, type LinkKind, type LinkTarget, type NoteTerms } from "../../../src/core/linker/trie";

const TABERU = "食べる.md";
const TABEMONO = "食べ物.md";
const MONO = "物.md";

function tracedTrie(): LinkTrie {
	return buildTrie([
		{ path: TABERU, kind: "vocab", terms: [{ key: "食べる", source: "title" }, { key: "食べ", source: "alias" }] },
		{ path: TABEMONO, kind: "vocab", terms: [{ key: "食べ物", source: "title" }] },
		{ path: MONO, kind: "vocab", terms: [{ key: "物", source: "title" }] },
	]);
}

/** Matches without their target lists, for tests about spans and the primary target. */
function hits(text: string, trie: LinkTrie, from?: number): Array<{ from: number; to: number; target: string }> {
	return scan(text, trie, from).map(({ from: start, to, target }) => ({ from: start, to, target }));
}

function targets(trie: LinkTrie, text: string): string[] {
	return scan(text, trie).map((m) => text.slice(m.from, m.to));
}

describe("scan", () => {
	it("AC-10.2 traces 食べ物を食べた to [食べ物, 食べ] with the longest match winning", () => {
		expect(hits("食べ物を食べた", tracedTrie())).toEqual([
			{ from: 0, to: 3, target: TABEMONO },
			{ from: 4, to: 6, target: TABERU },
		]);
	});

	it("AC-10.2 matches inside words", () => {
		expect(targets(tracedTrie(), "お食べ物です")).toEqual(["食べ物"]);
	});

	it("offsets results by `from`", () => {
		expect(hits("を物", tracedTrie(), 100)).toEqual([{ from: 101, to: 102, target: MONO }]);
	});

	it("resumes after a match instead of linking overlapping keys", () => {
		const trie = buildTrie([
			{ path: "ab.md", kind: "vocab", terms: [{ key: "ab", source: "title" }] },
			{ path: "bc.md", kind: "vocab", terms: [{ key: "bc", source: "title" }] },
		]);
		expect(hits("abc", trie)).toEqual([{ from: 0, to: 2, target: "ab.md" }]);
	});

	it("falls back to the last hit when a longer prefix dead-ends", () => {
		const trie = buildTrie([
			{ path: "a.md", kind: "vocab", terms: [{ key: "a", source: "title" }] },
			{ path: "abcd.md", kind: "vocab", terms: [{ key: "abcd", source: "title" }] },
		]);
		expect(hits("abcx", trie)).toEqual([{ from: 0, to: 1, target: "a.md" }]);
	});

	it("returns nothing for empty text or an empty trie", () => {
		expect(hits("", tracedTrie())).toEqual([]);
		expect(hits("食べ物", new LinkTrie())).toEqual([]);
	});

	it.each([
		["Latin keys match case-insensitively", "Genki", "I like GENKI books", [7, 12]],
		["keys are trimmed", "  物 ", "物", [0, 1]],
		["full-width Latin folds case outside the fast paths", "ＧＥ", "xｇｅ", [1, 3]],
		["NFD keys match NFC text", "\u304B\u3099", "\u304C\u3063\u3053\u3046", [0, 1]],
	])("%s", (_name, key, text, [from, to]) => {
		const trie = buildTrie([{ path: "x.md", kind: "vocab", terms: [{ key, source: "title" }] }]);
		expect(hits(text, trie)).toEqual([{ from, to, target: "x.md" }]);
	});

	describe("okurigana marks (#27)", () => {
		const reading = (): LinkTrie => buildTrie([{ path: TABERU, kind: "vocab", terms: [{ key: "たべる", source: "alias" }] }]);

		it.each([
			["an okurigana dot", "| た.べる | to eat |", [2, 6]],
			["an affix dash", "た-べる", [0, 4]],
		])("skips %s between kana; the match spans the original text", (_name, text, [from, to]) => {
			expect(hits(text, reading())).toEqual([{ from, to, target: TABERU }]);
		});

		it("keeps a mark that is part of the key", () => {
			const trie = buildTrie([{ path: "x.md", kind: "vocab", terms: [{ key: "た.べる", source: "title" }] }]);
			expect(hits("た.べる", trie)).toEqual([{ from: 0, to: 4, target: "x.md" }]);
		});

		it.each([
			["before the first kana", ".たべる", [1, 4]],
			["after the last kana", "たべる.", [0, 3]],
		])("does not take a mark %s into the match", (_name, text, [from, to]) => {
			expect(hits(text, reading())).toEqual([{ from, to, target: TABERU }]);
		});

		it.each([
			["next to Latin letters", "ab.c", "abc"],
			["next to kanji", "食.物", "食物"],
			["doubled", "た..べる", "たべる"],
			["other punctuation", "た。べる", "たべる"],
		])("does not skip a mark %s", (_name, text, key) => {
			const trie = buildTrie([{ path: "x.md", kind: "vocab", terms: [{ key, source: "title" }] }]);
			expect(hits(text, trie)).toEqual([]);
		});
	});

	it("ignores keys that are empty after normalisation", () => {
		const trie = buildTrie([{ path: "x.md", kind: "vocab", terms: [{ key: "   ", source: "alias" }] }]);
		expect(trie.keyCount).toBe(0);
		expect(hits("   ", trie)).toEqual([]);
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
			kind: "vocab",
			terms: [{ key: "食べ", source: o.source }],
		});
		expect(both(terms(a), terms(b))).toBe(winner);
		expect(both(terms(b), terms(a))).toBe(winner);
	});

	it("a note holding a key as title and alias counts as title", () => {
		const trie = buildTrie([
			{ path: "a.md", kind: "vocab", terms: [{ key: "食べ", source: "alias" }] },
			{ path: "z.md", kind: "vocab", terms: [{ key: "食べ", source: "alias" }, { key: "食べ", source: "title" }] },
		]);
		expect(hits("食べ", trie)[0]?.target).toBe("z.md");
	});
});

describe("patch", () => {
	it("adds a note without touching other keys", () => {
		const trie = tracedTrie();
		trie.setNote("た.md", [{ key: "た", source: "title" }], "vocab");
		expect(hits("食べ物を食べた", trie).map((m) => m.target)).toEqual([TABEMONO, TABERU, "た.md"]);
	});

	it("replaces a note's previous terms", () => {
		const trie = tracedTrie();
		trie.setNote(TABERU, [{ key: "食べる", source: "title" }], "vocab");
		expect(hits("食べた", trie)).toEqual([]);
		expect(hits("食べる", trie)).toEqual([{ from: 0, to: 3, target: TABERU }]);
	});

	it("removes a note and prunes its nodes", () => {
		const trie = tracedTrie();
		const before = trie.nodeCount;
		trie.setNote("新しい.md", [{ key: "新しい", source: "title" }], "vocab");
		expect(trie.nodeCount).toBe(before + 3);
		trie.removeNote("新しい.md");
		expect(trie.nodeCount).toBe(before);
		expect(hits("新しい", trie)).toEqual([]);
	});

	it("keeps shared prefixes when one owner is removed", () => {
		const trie = tracedTrie();
		trie.removeNote(TABEMONO);
		expect(hits("食べ物", trie)).toEqual([
			{ from: 0, to: 2, target: TABERU },
			{ from: 2, to: 3, target: MONO },
		]);
	});

	it("re-resolves the winner of a key with three owners after each patch", () => {
		const trie = buildTrie([
			{ path: "b.md", kind: "vocab", terms: [{ key: "食べ", source: "alias" }] },
			{ path: "m.md", kind: "vocab", terms: [{ key: "食べ", source: "title" }] },
			{ path: "a.md", kind: "vocab", terms: [{ key: "食べ", source: "alias" }] },
		]);
		const winner = (): string | undefined => scan("食べ", trie)[0]?.target;
		expect(winner()).toBe("m.md");
		trie.removeNote("m.md");
		expect(winner()).toBe("a.md");
		trie.removeNote("a.md");
		expect(winner()).toBe("b.md");
		trie.setNote("0.md", [{ key: "食べ", source: "alias" }], "vocab");
		expect(winner()).toBe("0.md");
		expect(trie.keyCount).toBe(1);
	});

	it("falls back to the next owner of an equal key", () => {
		const trie = buildTrie([
			{ path: "a.md", kind: "vocab", terms: [{ key: "食べ", source: "alias" }] },
			{ path: "b.md", kind: "vocab", terms: [{ key: "食べ", source: "alias" }] },
		]);
		trie.removeNote("a.md");
		expect(hits("食べ", trie)[0]?.target).toBe("b.md");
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
		const trie = buildTrie(letters.map((c) => ({ path: `${c}.md`, kind: "vocab" as const, terms: [{ key: `x${c}`, source: "title" as const }] })));
		expect(hits("xq xz", trie).map((m) => m.target)).toEqual(["q.md", "z.md"]);
		for (const c of letters) trie.removeNote(`${c}.md`);
		expect(trie.nodeCount).toBe(1);
		expect(hits("xq", trie)).toEqual([]);
	});

	it("counts distinct keys", () => {
		expect(tracedTrie().keyCount).toBe(4);
	});

	it("an empty term list removes the note", () => {
		const trie = tracedTrie();
		trie.setNote(MONO, [], "vocab");
		expect(hits("物", trie)).toEqual([]);
	});
});

/** Spec 005 (#46) F1: ranked targets of a shared key (SDD 005 criteria 1.1, 1.2, 1.3 and 1.5). */
describe("ranked targets", () => {
	const note = (path: string, kind: LinkKind, source: "title" | "alias", key = "さん"): NoteTerms => ({
		path,
		kind,
		terms: [{ key, source }],
	});
	const ranked = (trie: LinkTrie, text = "さん"): readonly LinkTarget[] | undefined => scan(text, trie)[0]?.targets;
	const paths = (trie: LinkTrie): string[] | undefined => ranked(trie)?.map((t) => t.path);

	it("ranks a title owner above an alias owner whatever the kind", () => {
		const notes = [note("Kanji/z.md", "kanji", "title"), note("Vocab/a.md", "vocab", "alias")];
		expect(paths(buildTrie(notes))).toEqual(["Kanji/z.md", "Vocab/a.md"]);
		expect(paths(buildTrie([...notes].reverse()))).toEqual(["Kanji/z.md", "Vocab/a.md"]);
		expect(paths(buildTrie(notes, { kindOrder: ["vocab", "grammar", "kanji"] }))).toEqual(["Kanji/z.md", "Vocab/a.md"]);
	});

	it("ranks owners of equal status vocab, grammar, kanji by default", () => {
		const notes = [note("a.md", "kanji", "alias"), note("b.md", "grammar", "alias"), note("c.md", "vocab", "alias")];
		expect(ranked(buildTrie(notes))).toEqual([
			{ path: "c.md", kind: "vocab" },
			{ path: "b.md", kind: "grammar" },
			{ path: "a.md", kind: "kanji" },
		]);
	});

	it("ranks owners of equal status by a custom kind order", () => {
		const notes = [note("a.md", "vocab", "title"), note("b.md", "grammar", "title"), note("c.md", "kanji", "title")];
		expect(paths(buildTrie(notes, { kindOrder: ["kanji", "vocab", "grammar"] }))).toEqual(["c.md", "a.md", "b.md"]);
		expect(paths(new LinkTrie({ kindOrder: ["grammar", "kanji", "vocab"] }))).toBeUndefined();
	});

	it("ranks owners of equal status and kind by path", () => {
		const notes = [note("b.md", "grammar", "alias"), note("a.md", "grammar", "alias"), note("c.md", "grammar", "alias")];
		expect(paths(buildTrie(notes))).toEqual(["a.md", "b.md", "c.md"]);
	});

	it("lists a note owning a key as title and alias once, as a title owner", () => {
		const both: NoteTerms = { path: "z.md", kind: "kanji", terms: [{ key: "さん", source: "alias" }, { key: "さん", source: "title" }] };
		const trie = buildTrie([note("a.md", "vocab", "title"), both]);
		expect(ranked(trie)).toEqual([
			{ path: "a.md", kind: "vocab" },
			{ path: "z.md", kind: "kanji" },
		]);
		trie.setNote("v.md", [{ key: "さん", source: "alias" }], "vocab");
		expect(paths(trie)).toEqual(["a.md", "z.md", "v.md"]);
	});

	it("follows the さん walkthrough through insert, add, remove and a custom order", () => {
		const SAN = "Vocab/さん.md";
		const YAMA = "Kanji/山.md";
		const SUFFIX = "Grammar/〜さん.md";
		const trie = new LinkTrie();
		trie.setNote(SAN, [{ key: "さん", source: "title" }], "vocab");
		expect(scan("さん", trie)[0]).toEqual({ from: 0, to: 2, target: SAN, targets: [{ path: SAN, kind: "vocab" }] });
		trie.setNote(YAMA, [{ key: "山", source: "title" }, { key: "さん", source: "alias" }], "kanji");
		expect(paths(trie)).toEqual([SAN, YAMA]);
		trie.setNote(SUFFIX, [{ key: "〜さん", source: "title" }, { key: "さん", source: "alias" }], "grammar");
		expect(paths(trie)).toEqual([SAN, SUFFIX, YAMA]);
		trie.removeNote(SAN);
		expect(scan("さん", trie)[0]?.target).toBe(SUFFIX);
		expect(ranked(trie)).toEqual([
			{ path: SUFFIX, kind: "grammar" },
			{ path: YAMA, kind: "kanji" },
		]);
		const notes: NoteTerms[] = [
			{ path: YAMA, kind: "kanji", terms: [{ key: "山", source: "title" }, { key: "さん", source: "alias" }] },
			{ path: SUFFIX, kind: "grammar", terms: [{ key: "〜さん", source: "title" }, { key: "さん", source: "alias" }] },
		];
		const custom = buildTrie(notes, { kindOrder: ["kanji", "vocab", "grammar"] });
		expect(scan("さん", custom)[0]?.target).toBe(YAMA);
		expect(paths(custom)).toEqual([YAMA, SUFFIX]);
	});

	it.each(LINK_KIND_IDS.flatMap((kind) => (["title", "alias"] as const).map((source) => [kind, source] as const)))(
		"keeps kind %s and %s status of a sole owner",
		(kind, source) => {
			const trie = buildTrie([note("m.md", kind, source)]);
			expect(ranked(trie)).toEqual([{ path: "m.md", kind }]);
			// A rival of the other status and the last kind shows the sole owner's status and kind were kept.
			const rivalKind: LinkKind = kind === "kanji" ? "vocab" : "kanji";
			trie.setNote("a.md", [{ key: "さん", source: source === "title" ? "alias" : "title" }], rivalKind);
			const expected = source === "title" ? ["m.md", "a.md"] : ["a.md", "m.md"];
			expect(ranked(trie)).toEqual(expected.map((path) => ({ path, kind: path === "m.md" ? kind : rivalKind })));
			trie.removeNote("a.md");
			expect(ranked(trie)).toEqual([{ path: "m.md", kind }]);
			trie.setNote("z.md", [{ key: "さん", source }], kind);
			expect(paths(trie)).toEqual(["m.md", "z.md"]);
		},
	);

	it("gives every match its ranked targets, the first being the target", () => {
		const trie = buildTrie([
			note("k.md", "kanji", "alias", "食べ"),
			note("g.md", "grammar", "alias", "食べ"),
			note("物.md", "vocab", "title", "物"),
		]);
		const matches = scan("食べ物", trie);
		expect(matches).toEqual([
			{ from: 0, to: 2, target: "g.md", targets: [{ path: "g.md", kind: "grammar" }, { path: "k.md", kind: "kanji" }] },
			{ from: 2, to: 3, target: "物.md", targets: [{ path: "物.md", kind: "vocab" }] },
		]);
		for (const m of matches) expect(m.target).toBe(m.targets[0]?.path);
	});

	it("keeps the ranking across remove, re-add and rename patches", () => {
		const trie = buildTrie(
			[note("v.md", "vocab", "alias"), note("g.md", "grammar", "alias"), note("k.md", "kanji", "alias")],
			{ kindOrder: ["kanji", "grammar", "vocab"] },
		);
		expect(paths(trie)).toEqual(["k.md", "g.md", "v.md"]);
		trie.removeNote("g.md");
		expect(paths(trie)).toEqual(["k.md", "v.md"]);
		trie.setNote("g.md", [{ key: "さん", source: "alias" }], "grammar");
		expect(paths(trie)).toEqual(["k.md", "g.md", "v.md"]);
		trie.removeNote("k.md");
		trie.setNote("a/k.md", [{ key: "さん", source: "alias" }], "kanji");
		expect(paths(trie)).toEqual(["a/k.md", "g.md", "v.md"]);
		trie.setNote("v.md", [{ key: "さん", source: "title" }], "vocab");
		expect(paths(trie)).toEqual(["v.md", "a/k.md", "g.md"]);
		expect(trie.keyCount).toBe(1);
	});
});

/** Spec 005 (#46) T5.3: memory layout of a shared key (SDD Quality Requirements, 20 MB at 100k keys). */
describe("shared key layout", () => {
	type Node = LinkTrie["root"];

	/** The node a key ends at; walks the children whatever their form (node, array or Map). */
	function endNode(trie: LinkTrie, key: string): Node | undefined {
		let node: Node | undefined = trie.root;
		for (let i = 0; i < key.length && node !== undefined; i++) {
			const code = key.charCodeAt(i);
			const kids: Node["kids"] = node.kids;
			if (kids === null) node = undefined;
			else if (kids instanceof Map) node = kids.get(code);
			else if (Array.isArray(kids)) node = kids.find((kid) => kid.code === code);
			else node = kids.code === code ? kids : undefined;
		}
		return node;
	}

	it("stores the owners of a shared key as flat path and sole-owner code pairs, without an object per owner", () => {
		const trie = buildTrie([
			{ path: "a.md", kind: "kanji", terms: [{ key: "さん", source: "alias" }] },
			{ path: "b.md", kind: "grammar", terms: [{ key: "さん", source: "alias" }] },
			{ path: "c.md", kind: "vocab", terms: [{ key: "さん", source: "title" }] },
		]);
		// Codes: 1 + kindIndex * 2 + (title ? 1 : 0), kind index vocab 0, grammar 1, kanji 2.
		expect(endNode(trie, "さん")?.owners).toEqual(["c.md", 2, "b.md", 3, "a.md", 5]);
		trie.removeNote("b.md");
		expect(endNode(trie, "さん")?.owners).toEqual(["c.md", 2, "a.md", 5]);
		trie.removeNote("c.md");
		expect(endNode(trie, "さん")?.owners).toBe(5);
	});
});

/**
 * IndexStore: maps, upsert/remove/rename, diffs and subscriber filtering
 * (SDD Internal API Changes `VaultIndex`, `NoteSummary`; ADR-3; `IndexChange`).
 */

import { describe, expect, it, vi } from "vitest";
import { createIndexStore, type ClassifyNote, type IndexStore, type NoteInput } from "../../../src/core/index/store";
import type { IndexChange, IndexFilter, KindId } from "../../../src/core/types";

const ROOT = "manabi";
const WHITELIST = ["reading", "meaning_en", "book_code", "chapter_code", "chapter_no", "collection_code"];

/** Test classifier: first `manabi/<kind>` tag wins (real rules are T3.1). */
const classify: ClassifyNote = ({ tags }) => {
	for (const tag of tags) {
		const [root, kind, sub] = tag.split("/");
		if (root !== ROOT || kind === undefined) continue;
		if (kind === "vocab" && sub !== undefined) return "vocab";
		if (sub === undefined && ["kanji", "grammar", "collection", "note", "book", "chapter", "exercise"].includes(kind)) {
			return kind as KindId;
		}
	}
	return null;
};

function makeStore(): IndexStore {
	return createIndexStore({ classify, propWhitelist: WHITELIST });
}

function note(path: string, over: Partial<Omit<NoteInput, "path">> = {}): NoteInput {
	return { path, mtime: 1, tags: [], frontmatter: {}, ...over };
}

function vocab(path: string, fm: Record<string, unknown> = {}, extraTags: string[] = []): NoteInput {
	return note(path, { tags: ["manabi/vocab/verb", ...extraTags], frontmatter: fm });
}

function book(path: string, code: string): NoteInput {
	return note(path, { tags: ["manabi/book", `manabi/book/${code.toLowerCase()}`], frontmatter: { book_code: code } });
}

function chapter(path: string, bookCode: string, no: unknown, code: string): NoteInput {
	return note(path, {
		tags: ["manabi/chapter", `manabi/book/${bookCode.toLowerCase()}`, `manabi/chapter/${code.toLowerCase()}`],
		frontmatter: { book_code: bookCode, chapter_no: no, chapter_code: code },
	});
}

const paths = (list: readonly { path: string }[]): string[] => list.map((s) => s.path).sort();

const NFD_GAKKOU = "\u304B\u3099\u3063\u3053\u3046"; // か + combining dakuten + っこう
const NFD_PATH = `語彙/${NFD_GAKKOU}.md`;
const NFC_PATH = "語彙/\u304C\u3063\u3053\u3046.md";

describe("IndexStore summaries", () => {
	it("builds a summary with NFC title from the file name, tags, aliases and handsoff", () => {
		const store = makeStore();
		store.upsert(vocab("語彙/食べる.md", { aliases: ["たべる", "食べ"] }, ["#handsoff"]));
		expect(store.get("語彙/食べる.md")).toEqual({
			path: "語彙/食べる.md",
			kind: "vocab",
			title: "食べる",
			mtime: 1,
			handsoff: true,
			tags: ["manabi/vocab/verb", "handsoff"],
			aliases: ["たべる", "食べ"],
			props: {},
		});
	});

	it("keeps only whitelisted frontmatter properties", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", { reading: "あ", meaning_en: "a", secret: "x", banner: "b.png", position: 1 }));
		expect(store.get("a.md")?.props).toEqual({ reading: "あ", meaning_en: "a" });
	});

	it("accepts a scalar alias and ignores non-string aliases", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", { aliases: "エー" }));
		store.upsert(vocab("b.md", { aliases: [1, "ビー", null] }));
		expect(store.get("a.md")?.aliases).toEqual(["エー"]);
		expect(store.get("b.md")?.aliases).toEqual(["ビー"]);
	});

	it("handles missing frontmatter and unclassified notes", () => {
		const store = makeStore();
		store.upsert(note("plain.md", { frontmatter: null, tags: ["other"] }));
		expect(store.get("plain.md")).toMatchObject({ kind: null, aliases: [], props: {}, handsoff: false });
	});

	it("is not handsoff for a tag that only starts with handsoff", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", {}, ["handsoff-later"]));
		expect(store.get("a.md")?.handsoff).toBe(false);
	});

	it("maps NFD and NFC paths to one key", () => {
		const store = makeStore();
		store.upsert(vocab(NFD_PATH));
		expect(store.get(NFC_PATH)?.title).toBe(NFD_GAKKOU.normalize("NFC"));
		store.upsert(vocab(NFC_PATH, { reading: "がく" }));
		expect(store.byKind("vocab")).toHaveLength(1);
		store.remove(NFD_PATH);
		expect(store.get(NFC_PATH)).toBeUndefined();
		expect(store.byKind("vocab")).toHaveLength(0);
	});
});

describe("IndexStore lookups", () => {
	it("maintains byKind across upsert, reclassification and remove", () => {
		const store = makeStore();
		store.upsert(vocab("a.md"));
		store.upsert(note("k.md", { tags: ["manabi/kanji"] }));
		expect(paths(store.byKind("vocab"))).toEqual(["a.md"]);
		store.upsert(note("a.md", { tags: ["manabi/grammar"] }));
		expect(store.byKind("vocab")).toEqual([]);
		expect(paths(store.byKind("grammar"))).toEqual(["a.md"]);
		store.remove("k.md");
		expect(store.byKind("kanji")).toEqual([]);
	});

	it("matches tags exactly, case- and '#'-insensitively", () => {
		const store = makeStore();
		store.upsert(vocab("time.md", {}, ["manabi/collection/time"]));
		store.upsert(vocab("zone.md", {}, ["manabi/collection/timezone"]));
		store.upsert(vocab("sub.md", {}, ["manabi/collection/time/extra"]));
		expect(paths(store.byTag("manabi/collection/time"))).toEqual(["time.md"]);
		expect(paths(store.byTag("#Manabi/Collection/Time"))).toEqual(["time.md"]);
		expect(store.byTag("manabi/collection/tim")).toEqual([]);
	});

	it("drops a note from tag buckets it no longer carries", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", {}, ["manabi/chapter/msa1c01"]));
		store.upsert(vocab("a.md", {}, ["manabi/chapter/msa1c02"]));
		expect(store.byTag("manabi/chapter/msa1c01")).toEqual([]);
		expect(paths(store.byTag("manabi/chapter/msa1c02"))).toEqual(["a.md"]);
	});

	it("finds notes by title and alias with nk keys, filtered by kind (AC-2.6)", () => {
		const store = makeStore();
		store.upsert(vocab("語彙/Genki.md", { aliases: ["げんき", "Genki"] }));
		store.upsert(note("文法/げんき.md", { tags: ["manabi/grammar"] }));
		expect(paths(store.findByName("  genki "))).toEqual(["語彙/Genki.md"]);
		expect(paths(store.findByName("げんき"))).toEqual(["文法/げんき.md", "語彙/Genki.md"]);
		expect(paths(store.findByName("げんき", ["vocab"]))).toEqual(["語彙/Genki.md"]);
		expect(store.findByName("ゲンキ")).toEqual([]);
		expect(store.findByName("げんき", [])).toEqual([]);
	});

	it("finds a name typed in NFD", () => {
		const store = makeStore();
		store.upsert(vocab(NFC_PATH));
		expect(paths(store.findByName(NFD_GAKKOU))).toEqual([NFC_PATH]);
	});

	it("forgets old aliases on update and all names on remove", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", { aliases: ["old"] }));
		store.upsert(vocab("a.md", { aliases: ["new"] }));
		expect(store.findByName("old")).toEqual([]);
		expect(paths(store.findByName("new"))).toEqual(["a.md"]);
		store.remove("a.md");
		expect(store.findByName("new")).toEqual([]);
		expect(store.findByName("a")).toEqual([]);
	});

	it("looks books and chapters up by exact code (AC-13.5)", () => {
		const store = makeStore();
		store.upsert(book("MSA1.md", "MSA1"));
		store.upsert(book("MSA1C.md", "MSA1C"));
		store.upsert(chapter("MSA1C01.md", "MSA1", 1, "MSA1C01"));
		expect(store.bookByCode("msa1")?.path).toBe("MSA1.md");
		expect(store.bookByCode("MSA1C")?.path).toBe("MSA1C.md");
		expect(store.bookByCode("msa")).toBeUndefined();
		expect(store.chapterByCode("msa1c01")?.path).toBe("MSA1C01.md");
		expect(store.chapterByCode("msa1c0")).toBeUndefined();
	});

	it("only indexes codes of the matching kind", () => {
		const store = makeStore();
		store.upsert(vocab("v.md", { book_code: "X1", chapter_code: "X1C01" }));
		expect(store.bookByCode("X1")).toBeUndefined();
		expect(store.chapterByCode("X1C01")).toBeUndefined();
	});

	it("resolves duplicate codes to the first path and survives removal of one", () => {
		const store = makeStore();
		store.upsert(book("b.md", "G1"));
		store.upsert(book("a.md", "G1"));
		expect(store.bookByCode("G1")?.path).toBe("a.md");
		store.remove("a.md");
		expect(store.bookByCode("G1")?.path).toBe("b.md");
	});

	it("drops a code when the note changes its code", () => {
		const store = makeStore();
		store.upsert(book("b.md", "G1"));
		store.upsert(book("b.md", "G2"));
		expect(store.bookByCode("G1")).toBeUndefined();
		expect(store.bookByCode("G2")?.path).toBe("b.md");
	});

	it("lists chapters of a book sorted by chapter_no, coercing strings", () => {
		const store = makeStore();
		store.upsert(chapter("c10.md", "MSA1", 10, "MSA1C10"));
		store.upsert(chapter("c2.md", "MSA1", "2", "MSA1C02"));
		store.upsert(chapter("cx.md", "MSA1", "x", "MSA1CX"));
		store.upsert(chapter("c1.md", "MSA1", 1, "MSA1C01"));
		store.upsert(chapter("other.md", "MSA1C", 0, "MSA1CC00"));
		expect(store.chaptersOf("msa1").map((s) => s.path)).toEqual(["c1.md", "c2.md", "c10.md", "cx.md"]);
		expect(store.chaptersOf("MSA1C").map((s) => s.path)).toEqual(["other.md"]);
		expect(store.chaptersOf("none")).toEqual([]);
	});

	it.each<[string, unknown]>([
		["null", null],
		["empty string", ""],
		["blank string", "  "],
		["boolean", true],
		["missing", undefined],
	])("sorts a chapter with a %s chapter_no last", (_name, no) => {
		const store = makeStore();
		store.upsert(chapter("blank.md", "G1", no, "G1CX"));
		store.upsert(chapter("c2.md", "G1", 2, "G1C02"));
		store.upsert(chapter("c0.md", "G1", "0", "G1C00"));
		expect(store.chaptersOf("G1").map((s) => s.path)).toEqual(["c0.md", "c2.md", "blank.md"]);
	});

	it("orders chapters with equal numbers by path", () => {
		const store = makeStore();
		store.upsert(chapter("b.md", "G1", 1, "G1C01B"));
		store.upsert(chapter("a.md", "G1", 1, "G1C01A"));
		expect(store.chaptersOf("G1").map((s) => s.path)).toEqual(["a.md", "b.md"]);
	});
});

describe("IndexStore diffs", () => {
	it("reports an added note", () => {
		const store = makeStore();
		const change = store.upsert(vocab("a.md"));
		expect(paths(change.added)).toEqual(["a.md"]);
		expect(change.removed).toEqual([]);
		expect(change.changed).toEqual([]);
	});

	it("ignores mtime-only changes but stores the new mtime", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", { reading: "あ" }));
		const change = store.upsert({ ...vocab("a.md", { reading: "あ" }), mtime: 99 });
		expect(change).toEqual({ added: [], removed: [], changed: [] });
		expect(store.get("a.md")?.mtime).toBe(99);
	});

	it("ignores changes to non-whitelisted properties", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", { other: 1 }));
		expect(store.upsert(vocab("a.md", { other: 2 })).changed).toEqual([]);
	});

	it.each<[string, NoteInput, string[]]>([
		["kind", note("a.md", { tags: ["manabi/kanji"], frontmatter: { aliases: ["x"], reading: "あ" } }), ["kind", "tags"]],
		["tags", vocab("a.md", { aliases: ["x"], reading: "あ" }, ["handsoff"]), ["tags"]],
		["aliases", vocab("a.md", { aliases: ["y"], reading: "あ" }), ["aliases"]],
		["props", vocab("a.md", { aliases: ["x"], reading: "い" }), ["props"]],
		["props (list value)", vocab("a.md", { aliases: ["x"], reading: ["あ"] }), ["props"]],
	])("reports the %s dirty bit", (_name, next, dirty) => {
		const store = makeStore();
		store.upsert(vocab("a.md", { aliases: ["x"], reading: "あ" }));
		const change = store.upsert(next);
		expect(change.changed).toHaveLength(1);
		expect([...(change.changed[0]?.dirty ?? [])].sort()).toEqual(dirty);
		expect(change.changed[0]?.old.props).toEqual({ reading: "あ" });
	});

	it("reports a removed note and nothing for an unknown path", () => {
		const store = makeStore();
		store.upsert(vocab("a.md"));
		expect(paths(store.remove("a.md").removed)).toEqual(["a.md"]);
		expect(store.remove("a.md")).toEqual({ added: [], removed: [], changed: [] });
	});

	it("reports a rename as a path change and moves every map entry", () => {
		const store = makeStore();
		store.upsert(vocab("old.md", { aliases: ["alias"] }, ["manabi/collection/time"]));
		const change = store.rename("old.md", vocab("new.md", { aliases: ["alias"] }, ["manabi/collection/time"]));
		expect(change.changed).toHaveLength(1);
		expect([...(change.changed[0]?.dirty ?? [])]).toEqual(["path"]);
		expect(store.get("old.md")).toBeUndefined();
		expect(store.findByName("old")).toEqual([]);
		expect(paths(store.findByName("new"))).toEqual(["new.md"]);
		expect(paths(store.findByName("alias"))).toEqual(["new.md"]);
		expect(paths(store.byTag("manabi/collection/time"))).toEqual(["new.md"]);
		expect(paths(store.byKind("vocab"))).toEqual(["new.md"]);
	});

	it("drops the note at the target path when a rename lands on it", () => {
		const store = makeStore();
		store.upsert(vocab("b.md", { aliases: ["bee"] }, ["manabi/collection/x"]));
		store.upsert(vocab("a.md"));
		const change = store.rename("a.md", vocab("b.md", {}, ["manabi/collection/y"]));
		expect(store.byTag("manabi/collection/x")).toEqual([]);
		expect(paths(store.byTag("manabi/collection/y"))).toEqual(["b.md"]);
		expect(paths(store.byKind("vocab"))).toEqual(["b.md"]);
		expect(store.findByName("bee")).toEqual([]);
		expect(store.get("a.md")).toBeUndefined();
		expect(store.get("b.md")?.tags).toContain("manabi/collection/y");
		expect(paths(change.removed)).toEqual(["b.md"]);
		expect(change.removed[0]?.tags).toContain("manabi/collection/x");
		expect(change.changed.map((c) => [c.old.path, c.new.path])).toEqual([["a.md", "b.md"]]);
		expect(change.added).toEqual([]);
	});

	it("diffs against the note at the target path when the old path is unknown", () => {
		const store = makeStore();
		store.upsert(vocab("b.md", {}, ["manabi/collection/x"]));
		const change = store.rename("ghost.md", vocab("b.md", {}, ["manabi/collection/y"]));
		expect(store.byTag("manabi/collection/x")).toEqual([]);
		expect(paths(store.byTag("manabi/collection/y"))).toEqual(["b.md"]);
		expect(change.added).toEqual([]);
		expect(change.removed).toEqual([]);
		expect([...(change.changed[0]?.dirty ?? [])]).toEqual(["tags"]);
	});

	it("treats a rename of an unknown path as an add", () => {
		const store = makeStore();
		const change = store.rename("ghost.md", vocab("new.md"));
		expect(paths(change.added)).toEqual(["new.md"]);
	});

	it("treats a rename that only changes NFD/NFC form as an upsert", () => {
		const store = makeStore();
		store.upsert(vocab(NFD_PATH));
		const change = store.rename(NFD_PATH, vocab(NFC_PATH));
		expect(change).toEqual({ added: [], removed: [], changed: [] });
		expect(store.get(NFC_PATH)?.path).toBe(NFC_PATH);
	});
});

describe("IndexStore subscriptions", () => {
	function received(store: IndexStore, filter: IndexFilter): IndexChange[] {
		const log: IndexChange[] = [];
		store.subscribe(filter, (c) => log.push(c));
		return log;
	}

	it("delivers only entries whose old or new state matches the filter", () => {
		const store = makeStore();
		store.upsert(vocab("a.md", {}, ["manabi/chapter/msa1c01"]));
		const log = received(store, { tags: ["manabi/chapter/msa1c01"] });
		// moved out of the chapter: matches the old state only
		const moved = store.upsert(vocab("a.md", {}, ["manabi/chapter/msa1c02"]));
		const unrelated = store.upsert(vocab("b.md", {}, ["manabi/chapter/msa1c02"]));
		store.publish(moved);
		store.publish(unrelated);
		expect(log).toHaveLength(1);
		expect(log[0]?.changed.map((c) => c.new.path)).toEqual(["a.md"]);
	});

	it("matches the new state too", () => {
		const store = makeStore();
		store.upsert(vocab("a.md"));
		const log = received(store, { kinds: ["kanji"] });
		store.publish(store.upsert(note("a.md", { tags: ["manabi/kanji"] })));
		expect(log).toHaveLength(1);
	});

	it("never matches msa1c for msa1 and timezone for time", () => {
		const store = makeStore();
		const log = received(store, { tags: ["manabi/book/msa1", "manabi/collection/time"] });
		store.publish(store.upsert(vocab("a.md", {}, ["manabi/book/msa1c", "manabi/collection/timezone"])));
		expect(log).toEqual([]);
	});

	it("combines filter fields with AND and values with OR", () => {
		const store = makeStore();
		const log = received(store, { kinds: ["vocab", "kanji"], tags: ["manabi/chapter/c1"] });
		store.publish(store.upsert(vocab("in.md", {}, ["manabi/chapter/c1"])));
		store.publish(store.upsert(note("wrongkind.md", { tags: ["manabi/grammar", "manabi/chapter/c1"] })));
		store.publish(store.upsert(vocab("wrongtag.md", {}, ["manabi/chapter/c2"])));
		expect(log.flatMap((c) => paths(c.added))).toEqual(["in.md"]);
	});

	it("filters by path in NFC, and the empty filter matches everything", () => {
		const store = makeStore();
		const byPath = received(store, { paths: [NFC_PATH] });
		const all = received(store, {});
		store.publish(store.upsert(vocab(NFD_PATH)));
		store.publish(store.upsert(vocab("other.md")));
		store.publish(store.remove("other.md"));
		expect(byPath).toHaveLength(1);
		expect(all).toHaveLength(3);
	});

	it("matches a rename by either path", () => {
		const store = makeStore();
		store.upsert(vocab("old.md"));
		const log = received(store, { paths: ["old.md"] });
		store.publish(store.rename("old.md", vocab("new.md")));
		expect(log).toHaveLength(1);
	});

	it("isolates a throwing subscriber and logs it", () => {
		const store = makeStore();
		const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
		const failure = new Error("boom");
		store.subscribe({}, () => {
			throw failure;
		});
		const log = received(store, {});
		expect(() => store.publish(store.upsert(vocab("a.md")))).not.toThrow();
		expect(log).toHaveLength(1);
		expect(error).toHaveBeenCalledWith("manabi: index subscriber failed", failure);
		error.mockRestore();
	});

	it("skips a subscriber that an earlier callback removed during the same publish", () => {
		const store = makeStore();
		let offLater = (): void => undefined;
		const first = received(store, {});
		store.subscribe({}, () => offLater());
		const later: IndexChange[] = [];
		offLater = store.subscribe({}, (c) => later.push(c));
		store.publish(store.upsert(vocab("a.md")));
		expect(first).toHaveLength(1);
		expect(later).toEqual([]);
	});

	it("publishes nothing for an empty change and stops after unsubscribe", () => {
		const store = makeStore();
		const log: IndexChange[] = [];
		const off = store.subscribe({}, (c) => log.push(c));
		store.publish({ added: [], removed: [], changed: [] });
		off();
		store.publish(store.upsert(vocab("a.md")));
		expect(log).toEqual([]);
	});
});

describe("IndexStore state", () => {
	it("starts building and becomes ready", () => {
		const store = makeStore();
		expect(store.state).toBe("building");
		store.markReady();
		expect(store.state).toBe("ready");
	});
});

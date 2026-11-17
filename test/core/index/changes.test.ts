import { describe, expect, it } from "vitest";
import { createChangeAccumulator, type ChangeAccumulator } from "../../../src/core/index/changes";
import { createIndexStore, type IndexStore, type NoteInput } from "../../../src/core/index/store";
import type { IndexChange } from "../../../src/core/types";

const NONE: IndexChange = { added: [], removed: [], changed: [] };

function note(path: string, tags: string[] = ["manabi/kanji"], frontmatter: Record<string, unknown> = {}): NoteInput {
	return { path, mtime: 1, tags, frontmatter };
}

/** A real store whose every change goes into one accumulator. */
function setup(seed: NoteInput[] = []): { store: IndexStore; acc: ChangeAccumulator; run: (c: IndexChange) => void } {
	const store = createIndexStore({ classify: ({ tags }) => (tags.includes("manabi/kanji") ? "kanji" : null), propWhitelist: ["reading"] });
	for (const n of seed) store.upsert(n);
	const acc = createChangeAccumulator();
	return { store, acc, run: (c) => acc.add(c) };
}

describe("createChangeAccumulator", () => {
	it("takes an empty change when nothing was added", () => {
		const { acc } = setup();

		expect(acc.take()).toEqual(NONE);
	});

	it("drops a note that was added and removed in the same window", () => {
		const { store, acc, run } = setup();

		run(store.upsert(note("a.md")));
		run(store.remove("a.md"));

		expect(acc.take()).toEqual(NONE);
	});

	it("reports a note added then changed as one added entry with the latest summary", () => {
		const { store, acc, run } = setup();

		run(store.upsert(note("a.md")));
		run(store.upsert(note("a.md", ["manabi/kanji", "x"])));

		const change = acc.take();
		expect(change.added.map((s) => s.tags)).toEqual([["manabi/kanji", "x"]]);
		expect(change.changed).toEqual([]);
	});

	it("diffs repeated changes against the state at the start of the window", () => {
		const { store, acc, run } = setup([note("a.md")]);
		const base = store.get("a.md");

		run(store.upsert(note("a.md", ["manabi/kanji", "x"])));
		run(store.upsert(note("a.md", ["manabi/kanji", "x"], { reading: "に" })));

		const change = acc.take();
		expect(change.changed).toHaveLength(1);
		expect(change.changed[0]?.old).toBe(base);
		expect(change.changed[0]?.new).toBe(store.get("a.md"));
		expect([...(change.changed[0]?.dirty ?? [])].sort()).toEqual(["props", "tags"]);
	});

	it("reports nothing when a note changes back to its original state", () => {
		const { store, acc, run } = setup([note("a.md")]);

		run(store.upsert(note("a.md", ["manabi/kanji", "x"])));
		run(store.upsert(note("a.md")));

		expect(acc.take()).toEqual(NONE);
	});

	it("keeps one entry from the old to the new path for a rename followed by a change", () => {
		const { store, acc, run } = setup([note("a.md")]);
		const base = store.get("a.md");

		run(store.rename("a.md", note("b.md")));
		run(store.upsert(note("b.md", ["manabi/kanji", "x"])));

		const change = acc.take();
		expect(change.added).toEqual([]);
		expect(change.removed).toEqual([]);
		expect(change.changed).toHaveLength(1);
		expect(change.changed[0]?.old).toBe(base);
		expect(change.changed[0]?.new.path).toBe("b.md");
		expect([...(change.changed[0]?.dirty ?? [])].sort()).toEqual(["path", "tags"]);
	});

	it("reports the note at an occupied rename target as removed beside the rename", () => {
		const { store, acc, run } = setup([note("a.md"), note("b.md", ["manabi/kanji", "old"])]);
		const clash = store.get("b.md");

		run(store.rename("a.md", note("b.md")));

		const change = acc.take();
		expect(change.removed).toEqual([clash]);
		expect(change.changed.map((c) => [c.old.path, c.new.path])).toEqual([["a.md", "b.md"]]);
	});

	it("reports a note removed and re-added at the same path as removed plus added", () => {
		const { store, acc, run } = setup([note("a.md")]);
		const base = store.get("a.md");

		run(store.remove("a.md"));
		run(store.upsert(note("a.md", ["manabi/kanji", "x"])));

		const change = acc.take();
		expect(change.removed).toEqual([base]);
		expect(change.added).toEqual([store.get("a.md")]);
		expect(change.changed).toEqual([]);
	});

	it("matches paths by NFC so an NFD spelling continues the same entry", () => {
		const { store, acc, run } = setup();
		const nfd = "ご.md".normalize("NFD");

		run(store.upsert(note("ご.md")));
		run(store.remove(nfd));

		expect(acc.take()).toEqual(NONE);
	});

	it("starts a new window after take", () => {
		const { store, acc, run } = setup();
		run(store.upsert(note("a.md")));

		acc.take();

		expect(acc.take()).toEqual(NONE);
	});

	it("reports a removal of a note that existed before the window", () => {
		const { store, acc, run } = setup([note("a.md")]);
		const base = store.get("a.md");

		run(store.remove("a.md"));

		expect(acc.take()).toEqual({ added: [], removed: [base], changed: [] });
	});
});

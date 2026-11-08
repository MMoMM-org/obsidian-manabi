/**
 * Home and side-panel overview: counts, recent study notes, last chapter, empty flag
 * (SDD F14, AC-14.1; Decisions Log 2026-11-07 "last chapter").
 */

import { describe, expect, it } from "vitest";
import { buildOverview, RECENT_LIMIT } from "../../src/core/overview";
import type { KindId, NoteSummary } from "../../src/core/types";

const ROOT = "manabi";
let seq = 0;

function note(kind: KindId | null, mtime: number, tags: string[] = []): NoteSummary {
	seq += 1;
	return {
		path: `n${seq}.md`,
		kind,
		title: `n${seq}`,
		mtime,
		handsoff: false,
		tags,
		aliases: [],
		props: {},
	};
}

describe("buildOverview", () => {
	it("AC-14.1 counts notes per kind with every kind present", () => {
		const o = buildOverview([note("vocab", 1), note("vocab", 2), note("book", 3), note(null, 4)], ROOT);
		expect(o.counts).toEqual({
			vocab: 2,
			kanji: 0,
			grammar: 0,
			collection: 0,
			note: 0,
			book: 1,
			chapter: 0,
			exercise: 0,
		});
	});

	it("AC-14.1 lists at most 10 recent study notes, newest first", () => {
		const notes = Array.from({ length: 15 }, (_, i) => note("vocab", i));
		const o = buildOverview(notes, ROOT);
		expect(RECENT_LIMIT).toBe(10);
		expect(o.recent.map((n) => n.mtime)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
	});

	it("recent excludes books, chapters and non-Manabi notes", () => {
		const study = (["vocab", "kanji", "grammar", "collection", "note", "exercise"] as const).map((k, i) =>
			note(k, i),
		);
		const o = buildOverview([...study, note("book", 100), note("chapter", 101), note(null, 102)], ROOT);
		expect(o.recent.map((n) => n.kind)).toEqual(["exercise", "note", "collection", "grammar", "kanji", "vocab"]);
	});

	it("breaks mtime ties by path for a stable order", () => {
		const a = { ...note("vocab", 5), path: "a.md" };
		const b = { ...note("vocab", 5), path: "b.md" };
		expect(buildOverview([b, a], ROOT).recent.map((n) => n.path)).toEqual(["a.md", "b.md"]);
	});

	it("AC-14.1 last chapter = chapter tag of the most recently modified study note", () => {
		const o = buildOverview(
			[
				note("vocab", 1, [`${ROOT}/chapter/g1-l1`]),
				note("grammar", 3, [`${ROOT}/grammar`, `${ROOT}/book/g1`, `${ROOT}/chapter/g1-l2`]),
				note("chapter", 9, [`${ROOT}/chapter`, `${ROOT}/chapter/g1-l9`]),
			],
			ROOT,
		);
		expect(o.lastChapterCode).toBe("g1-l2");
	});

	it("last chapter skips newer study notes without a chapter tag", () => {
		const o = buildOverview(
			[note("vocab", 1, [`${ROOT}/chapter/g1-l1`]), note("kanji", 5, [`${ROOT}/kanji`])],
			ROOT,
		);
		expect(o.lastChapterCode).toBe("g1-l1");
	});

	it.each([
		["no study note has a chapter tag", [note("vocab", 1, [`${ROOT}/vocab/noun`])]],
		["chapter tag under another root", [note("vocab", 1, ["other/chapter/x"])]],
		["no notes", []],
	])("last chapter is null when %s", (_name, notes) => {
		expect(buildOverview(notes, ROOT).lastChapterCode).toBeNull();
	});

	it.each([
		["no notes at all", [], true],
		["only non-Manabi notes", [note(null, 1)], true],
		["one Manabi note", [note("book", 1)], false],
	])("empty flag: %s → %s", (_name, notes, empty) => {
		expect(buildOverview(notes, ROOT).empty).toBe(empty);
	});
});

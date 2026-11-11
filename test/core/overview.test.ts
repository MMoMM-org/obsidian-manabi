/**
 * Home and side-panel overview: counts, recent study notes, last chapter, empty flag
 * (SDD F14, AC-14.1; Decisions Log 2026-11-07 "last chapter").
 */

import { describe, expect, it } from "vitest";
import { buildOverview, changedLabel, RECENT_LIMIT } from "../../src/core/overview";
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

	it("last chapter matches the chapter tag as a tag key, as the side panel's place does", () => {
		const o = buildOverview([note("vocab", 1, ["#Manabi/Chapter/G1-L1"])], ROOT);
		expect(o.lastChapterCode).toBe("g1-l1");
	});

	it.each([
		["no study note has a chapter tag", [note("vocab", 1, [`${ROOT}/vocab/noun`])]],
		["chapter tag under another root", [note("vocab", 1, ["other/chapter/x"])]],
		["the chapter tag has no code", [note("vocab", 1, [`${ROOT}/chapter/`])]],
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

	it("AC-14.1 lastChapterNote is the newest study note with a chapter tag", () => {
		const tagged = note("vocab", 2, [`${ROOT}/chapter/g1-l1`]);
		const o = buildOverview([note("vocab", 1, [`${ROOT}/chapter/g1-l0`]), tagged, note("kanji", 5)], ROOT);
		expect(o.lastChapterNote).toBe(tagged);
	});

	it("lastChapterNote is null without a chapter tag", () => {
		expect(buildOverview([note("vocab", 1)], ROOT).lastChapterNote).toBeNull();
	});
});

describe("changedLabel", () => {
	const now = new Date(2026, 10, 11, 18, 30).getTime();

	it.each([
		["same day", new Date(2026, 10, 11, 9, 5), "today 09:05"],
		["start of today", new Date(2026, 10, 11, 0, 0), "today 00:00"],
		["later today (clock skew)", new Date(2026, 10, 11, 23, 59), "today 23:59"],
		["previous day", new Date(2026, 10, 10, 23, 59), "yesterday"],
		["two days ago", new Date(2026, 10, 9, 12, 0), "9 Nov"],
		["earlier this year", new Date(2026, 0, 4, 12, 0), "4 Jan"],
		["previous year", new Date(2025, 11, 31, 12, 0), "31 Dec 2025"],
		["tomorrow", new Date(2026, 10, 12, 8, 0), "12 Nov"],
	])("%s → %s", (_name, when, label) => {
		expect(changedLabel(when.getTime(), now)).toBe(label);
	});

	it("yesterday across a month boundary", () => {
		const first = new Date(2026, 2, 1, 8, 0).getTime();
		expect(changedLabel(new Date(2026, 1, 28, 20, 0).getTime(), first)).toBe("yesterday");
	});
});

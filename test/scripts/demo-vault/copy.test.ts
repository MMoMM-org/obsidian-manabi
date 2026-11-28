/** Copy step of the demo-vault build (scripts/demo-vault/copy.ts), on in-memory notes in Manabi's format. */

import { describe, expect, it } from "vitest";
import {
	DEMO_TAG,
	allowedProperties,
	copyNote,
	demoIndex,
	isManabiTag,
	type CopiedNote,
	type CopyEnv,
	type DemoKind,
	type DemoIndex,
	type SourceNote,
} from "../../../scripts/demo-vault/copy";
import { ImageIndex } from "../../../scripts/demo-vault/images";
import { Counter } from "../../../scripts/demo-vault/report";
import { demoSettings, yamlPort } from "../../../scripts/demo-vault/vault";
import type { KindId } from "../../../src/core/types";

const VOCAB = "日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)/行く.md";
const BOOKS = "学習資料 - がくしゅうしりょう (Learning Materials)/本 - ほん (Books)";

function note(path: string, fm: Record<string, unknown>, body = "\nText.\n"): SourceNote {
	const title = path.split("/").pop()?.replace(/\.md$/, "") ?? "";
	return { path, title, fm, body };
}

function vocab(extra: Record<string, unknown> = {}, body = "\n```manabi-vocab\n```\n\n## Flashcard\n行く:=:gehen\n"): SourceNote {
	return note(
		VOCAB,
		{
			tags: ["manabi/vocab/verb", "linker-include", "ankikaado", "fukushuu/vocab/verb", DEMO_TAG],
			aliases: [],
			created: "2025-03-29",
			reading: "いく",
			kanji_form: ["行く"],
			romaji: "iku",
			meaning_en: "to go",
			meaning_native: "gehen",
			verb_class: "godan",
			forms_masu: "行きます",
			description: "gehen",
			...extra,
		},
		body,
	);
}

function chapter(extra: Record<string, unknown> = {}, tags: string[] = []): SourceNote {
	return note(`${BOOKS}/Marugoto/A1/MSA1C02.md`, {
		tags: ["manabi/chapter", "manabi/book/msa1", "manabi/chapter/msa1c02", ...tags, DEMO_TAG],
		book: "[[Marugoto Rikai A1]]",
		book_code: "MSA1",
		chapter_no: 2,
		chapter_code: "MSA1C02",
		description: "Family",
		...extra,
	});
}

function book(extra: Record<string, unknown> = {}): SourceNote {
	return note(`${BOOKS}/Marugoto/Marugoto Rikai A1.md`, {
		tags: ["manabi/book", "manabi/book/msa1", DEMO_TAG],
		book_name: "Marugoto Rikai A1",
		book_code: "MSA1",
		...extra,
	});
}

function collection(code = "particles"): SourceNote {
	return note(`日本語の柱 - にほんごのはしら (Pillars of Japanese)/コレクション/${code}.md`, {
		tags: ["manabi/collection", `manabi/collection/${code}`, DEMO_TAG],
		collection_code: code,
	});
}

const grammar = (tags: string[] = [], body?: string): SourceNote =>
	note("日本語の柱 - にほんごのはしら (Pillars of Japanese)/文法 - ぶんぽう (Grammar)/Particle - か.md", { tags: ["manabi/grammar", "linker-include", ...tags, DEMO_TAG], pattern: "か" }, body);

function env(notes: readonly SourceNote[] = [vocab(), book(), chapter()], over: Partial<CopyEnv> = {}): CopyEnv {
	const settings = demoSettings();
	return { settings, demo: demoIndex(notes, ["Romaji input table"], settings), images: new ImageIndex([]), yaml: yamlPort, counts: new Counter(), ...over };
}

function copied(res: CopiedNote): { path: string; text: string; kind: DemoKind } {
	if (!("text" in res)) throw new Error(`expected a copy, got findings: ${res.findings.join("; ")}`);
	return res;
}

function frontmatter(res: CopiedNote): Record<string, unknown> {
	const text = copied(res).text;
	const close = text.indexOf("\n---\n");
	return yamlPort.parse(text.slice(4, close + 1)) as Record<string, unknown>;
}

describe("copyNote", () => {
	it("DB-2.1 keeps a vocab note's properties, their order and its body; writes Manabi's YAML", () => {
		const res = copied(copyNote(vocab(), env()));
		const { tags, ...rest } = vocab().fm;
		const expectedFm = { tags: (tags as string[]).filter((t) => t !== DEMO_TAG), ...rest };
		expect(res).toEqual({
			path: VOCAB,
			kind: "vocab",
			text: `---\n${yamlPort.stringify(expectedFm)}---\n\n\`\`\`manabi-vocab\n\`\`\`\n\n## Flashcard\n行く:=:gehen\n`,
		});
		expect(Object.keys(frontmatter(res))).toEqual(Object.keys(expectedFm));
	});

	it("DB-1.4 removes manabi/demo from the tags and from the text", () => {
		const res = copied(copyNote(vocab({}, "\nA demo note #manabi/demo here.\n"), env()));
		expect(frontmatter(res)["tags"]).not.toContain(DEMO_TAG);
		expect(res.text).not.toContain("manabi/demo");
		expect(res.text).toContain("A demo note here.");
	});

	it("DB-3.1 removes banner properties of books and chapters and counts them", () => {
		const banners = { banner: "[[Marugoto Work 1.jpg]]", "banner-height": 480, "banner-display": "cover", "banner-x": 0.5, "banner-y": 0.3 };
		for (const source of [book(banners), chapter(banners)]) {
			const e = env();
			const fm = frontmatter(copyNote(source, e));
			expect(Object.keys(fm).filter((k) => k.startsWith("banner"))).toEqual([]);
			expect(e.counts.get("property-removed")).toBe(5);
		}
	});

	it("DB-3.6 removes sr-* properties and counts them as review data", () => {
		const e = env();
		const fm = frontmatter(copyNote(vocab({ "sr-due": "2026-11-20", "sr-interval": 3, "sr-ease": 250 }), e));
		expect(Object.keys(fm).filter((k) => k.startsWith("sr-"))).toEqual([]);
		expect(e.counts.get("review-data-removed")).toBe(3);
	});

	it("DB-3.6 removes SR comments from the body", () => {
		const res = copied(copyNote(vocab({}, "\n## Flashcard\n行く:=:gehen <!--SR:!2026-11-20,3,250-->\n"), env()));
		expect(res.text).toContain("行く:=:gehen\n");
		expect(res.text).not.toContain("<!--SR:");
	});

	it("DB-3.5 removes a collection tag without its collection, in the properties and the text, and counts it", () => {
		const e = env();
		const res = copied(copyNote(grammar(["manabi/collection/particles"], "\nQuestion particle.\n\n#manabi/collection/particles\n"), e));
		expect(frontmatter(res)["tags"]).toEqual(["manabi/grammar", "linker-include"]);
		expect(res.text).not.toContain("particles");
		expect(e.counts.get("stale-tag-removed")).toBe(2);
	});

	it("DB-3.5 / DB-3.7 counts an inline stale tag once as stale-tag-removed; an inline demo tag as tag-removed", () => {
		const stale = env();
		copied(copyNote(grammar([], "\nQuestion particle.\n\n#manabi/collection/particles\n"), stale));
		expect(stale.counts.get("stale-tag-removed")).toBe(1);
		expect(stale.counts.get("tag-removed")).toBe(0);
		const demo = env();
		copied(copyNote(grammar([], `\nQuestion particle.\n\n#${DEMO_TAG}\n`), demo));
		expect(demo.counts.get("tag-removed")).toBe(1);
		expect(demo.counts.get("stale-tag-removed")).toBe(0);
	});

	it("DB-3.5 keeps a collection tag whose collection is in the demo", () => {
		const e = env([collection()]);
		const res = copied(copyNote(grammar(["manabi/collection/particles"], "\n#manabi/collection/particles\n"), e));
		expect(frontmatter(res)["tags"]).toContain("manabi/collection/particles");
		expect(res.text).toContain("#manabi/collection/particles");
		expect(e.counts.get("stale-tag-removed")).toBe(0);
	});

	it("DB-3.5 removes book, chapter and review chapter tags without their notes; keeps them with", () => {
		const tags = ["fukushuu/chapter/msa1c02"];
		const source = note(`${BOOKS}/Marugoto/A1/Exercise 1.md`, { tags: ["manabi/exercise", "manabi/book/msa1", "manabi/chapter/msa1c02", ...tags, DEMO_TAG] });
		const without = env([source]);
		expect(frontmatter(copyNote(source, without))["tags"]).toEqual(["manabi/exercise"]);
		expect(without.counts.get("stale-tag-removed")).toBe(3);
		const withNotes = env([source, book(), chapter()]);
		expect(frontmatter(copyNote(source, withNotes))["tags"]).toEqual(["manabi/exercise", "manabi/book/msa1", "manabi/chapter/msa1c02", ...tags]);
	});

	it("DB-4.1 / DB-7.3 refuses a property Manabi does not write", () => {
		const res = copyNote(vocab({ mood: "tired" }), env());
		expect(res).toEqual({ path: VOCAB, findings: [expect.stringContaining("property mood")] });
		expect("findings" in res && res.findings[0]).toContain(VOCAB);
	});

	it("DB-4.1 allows copied book properties on chapters and exercises only", () => {
		expect(copyNote(chapter({ icon: "📘" }), env())).toHaveProperty("text");
		expect(copyNote(vocab({ icon: "📘" }), env())).toHaveProperty("findings");
	});

	it("DB-4.2 / DB-7.3 refuses a tag Manabi does not write, in the properties and in the text", () => {
		const e = env();
		e.settings.reviews.tag = "fukushuu";
		const res = copyNote(vocab({ tags: ["manabi/vocab/verb", "private/diary", DEMO_TAG] }, "\nToday #review here.\n"), e);
		expect(res).toEqual({
			path: VOCAB,
			findings: [expect.stringContaining("tag private/diary"), expect.stringContaining("tag review")],
		});
	});

	it("DB-4.2 reports a foreign tag once when it is in the properties and in the text", () => {
		const res = copyNote(vocab({ tags: ["manabi/vocab/verb", "private/diary", DEMO_TAG] }, "\nToday #private/diary here.\n"), env());
		expect(res).toEqual({ path: VOCAB, findings: [expect.stringContaining("tag private/diary")] });
	});

	it("DB-2.1 adds no tags property to a note without one; with no kind tag it is refused (DB-4.3)", () => {
		const res = copyNote(note("Somewhere/Untagged.md", { description: "x" }, "\n#manabi/vocab/verb\n"), env());
		expect(res).toEqual({ path: "Somewhere/Untagged.md", findings: [expect.stringContaining("not recognise")] });
	});

	it("DB-1.4 / DB-3.1 SDD walkthrough: chapter MSA1C02 keeps its Manabi tags, loses banners and manabi/demo", () => {
		const source = note(`${BOOKS}/Marugoto/A1/MSA1C02.md`, {
			tags: ["manabi/chapter", "manabi/book/msa1", "manabi/chapter/msa1c02", DEMO_TAG],
			book: "[[Marugoto Rikai A1]]",
			book_code: "MSA1",
			chapter_no: 2,
			chapter_code: "MSA1C02",
			banner: "[[Marugoto Work 1.jpg]]",
			"banner-height": 480,
			"banner-display": "cover",
			description: "Family",
		});
		const e = env();
		const res = copyNote(source, e);
		expect(copied(res).kind).toBe("chapter");
		expect(Object.entries(frontmatter(res))).toEqual([
			["tags", ["manabi/chapter", "manabi/book/msa1", "manabi/chapter/msa1c02"]],
			["book", "[[Marugoto Rikai A1]]"],
			["book_code", "MSA1"],
			["chapter_no", 2],
			["chapter_code", "MSA1C02"],
			["description", "Family"],
		]);
		expect(copied(res).text).not.toContain("manabi/demo");
		expect(e.counts.lines()).toEqual(["property-removed: banner 1", "property-removed: banner-display 1", "property-removed: banner-height 1"]);
	});

	it("DB-4.3 refuses a note Manabi does not recognise that has a property besides its tags", () => {
		const res = copyNote(note("Somewhere/Loose.md", { tags: [DEMO_TAG], description: "x" }), env());
		expect(res).toEqual({ path: "Somewhere/Loose.md", findings: [expect.stringContaining("not recognise")] });
	});

	it("DB-4.3 refuses a note Manabi does not recognise that keeps a tag besides manabi/demo, in the properties or the text", () => {
		const inProps = copyNote(note("Somewhere/Loose.md", { tags: ["linker-include", DEMO_TAG] }), env());
		expect(inProps).toEqual({ path: "Somewhere/Loose.md", findings: [expect.stringContaining("not recognise")] });
		const inText = copyNote(note("Somewhere/Loose.md", { tags: [DEMO_TAG] }, "\nSee #manabi/vocab/verb.\n"), env());
		expect(inText).toEqual({ path: "Somewhere/Loose.md", findings: [expect.stringContaining("not recognise")] });
	});

	it("DB-4.3 copies a plain note: no Manabi kind, no property and no tag besides manabi/demo", () => {
		const source = note("受信箱 - じゅしんばこ (Inbox)/About the Inbox.md", { tags: [DEMO_TAG] }, "# Inbox\n\nWhere new notes go.\n");
		const res = copyNote(source, env());
		expect(copied(res).kind).toBe("plain");
		expect(copied(res).text).toBe("---\ntags: []\n---\n# Inbox\n\nWhere new notes go.\n");
	});

	it("DB-4.3 refuses an old-format note: no kind, and its tags are foreign", () => {
		const res = copyNote(note("Old/行く.md", { tags: ["nihongo/vocab/verb", DEMO_TAG], NihongoDictionary: "いく" }), env());
		expect(res).toEqual({ path: "Old/行く.md", findings: [expect.stringContaining("not recognise"), expect.stringContaining("tag nihongo/vocab/verb")] });
	});

	it("DB-4.3 refuses old-format properties and tags also on a note with a Manabi kind tag (DB-4.1, DB-4.2)", () => {
		const res = copyNote(book({ BookCode: "MSA1", tags: ["manabi/book", "gakushuu/book", DEMO_TAG] }), env());
		expect("findings" in res && res.findings).toEqual([expect.stringContaining("property BookCode"), expect.stringContaining("tag gakushuu/book")]);
	});

	it("Rule 4 returns every finding of a note together", () => {
		const res = copyNote(vocab({ mood: "tired", weather: "rain", tags: ["manabi/vocab/verb", "private/diary"] }), env());
		expect("findings" in res && res.findings).toEqual([
			expect.stringContaining("property mood"),
			expect.stringContaining("property weather"),
			expect.stringContaining("tag private/diary"),
		]);
	});

	it("DB-2.2 copies a note of every kind by the same rules and reports its kind", () => {
		const pillars = "日本語の柱 - にほんごのはしら (Pillars of Japanese)";
		const notes: Array<[KindId, SourceNote]> = [
			["vocab", vocab()],
			["kanji", note(`${pillars}/漢字/行.md`, { tags: ["manabi/kanji", "linker-include", "ankikaado", DEMO_TAG], on_readings: ["コウ"], strokes: 6 })],
			["grammar", grammar()],
			["collection", collection()],
			["book", book()],
			["chapter", chapter()],
			["exercise", note(`${BOOKS}/Ex.md`, { tags: ["manabi/exercise", "manabi/chapter/msa1c02", DEMO_TAG], chapter: "[[MSA1C02]]", chapter_code: "MSA1C02" })],
			["note", note("個人学習/Note.md", { tags: ["manabi/note/culture", DEMO_TAG], description: "x" })],
		];
		const e = env(notes.map(([, n]) => n));
		expect(notes.map(([, n]) => copied(copyNote(n, e)).kind)).toEqual(notes.map(([k]) => k));
	});

	it("keeps links to demo notes and repo-provided notes; turns others into text", () => {
		const res = copied(copyNote(vocab({}, "\nSee [[MSA1C02]], [[Romaji input table]] and [[Private]].\n"), env()));
		expect(res.text).toContain("See [[MSA1C02]], [[Romaji input table]] and Private.");
	});
});

describe("allowedProperties", () => {
	const settings = demoSettings();

	it("DB-4.1 matches forms_* and banner* by prefix and compares other keys exactly", () => {
		expect(allowedProperties("vocab", settings)("forms_te")).toBe(true);
		expect(allowedProperties("chapter", settings)("banner-height")).toBe(true);
		expect(allowedProperties("vocab", settings)("Reading")).toBe(false);
		expect(allowedProperties("vocab", settings)("banner")).toBe(false);
	});

	it("DB-4.1 treats the tag entries of AUTO_KEYS as no property", () => {
		expect(allowedProperties("vocab", settings)("linker-include tag")).toBe(false);
		expect(allowedProperties("vocab", settings)("flashcard tag")).toBe(false);
	});

	it("DB-4.1 allows copyBookProperties on chapter and exercise", () => {
		expect(allowedProperties("chapter", settings)("icon")).toBe(true);
		expect(allowedProperties("exercise", settings)("icon")).toBe(true);
		expect(allowedProperties("book", settings)("icon")).toBe(false);
	});
});

describe("isManabiTag", () => {
	const settings = demoSettings();

	it("DB-4.2 accepts the tag root, the review root, the flashcard tag and linker-include", () => {
		for (const tag of ["manabi/vocab/verb", "Manabi/Book/MSA1", "fukushuu/vocab/verb", "ankikaado", "linker-include", "#manabi/grammar"]) {
			expect(isManabiTag(tag, settings)).toBe(true);
		}
	});

	it("DB-4.2 refuses foreign tags", () => {
		for (const tag of ["private/diary", "review", "manabi", "fukushuu", "nihongo/vocab", "manabix/vocab"]) {
			expect(isManabiTag(tag, settings)).toBe(false);
		}
	});
});

describe("demoIndex", () => {
	it("holds the note names and the code tags of the selected books, chapters and collections", () => {
		const settings = demoSettings();
		const index: DemoIndex = demoIndex([book(), chapter(), collection("Set")], ["Romaji input table"], settings);
		expect([...index.names].sort()).toEqual(["marugoto rikai a1", "msa1c02", "romaji input table", "set"].sort());
		expect([...index.tags].sort()).toEqual(["fukushuu/chapter/msa1c02", "manabi/book/msa1", "manabi/chapter/msa1c02", "manabi/collection/set"]);
	});
});

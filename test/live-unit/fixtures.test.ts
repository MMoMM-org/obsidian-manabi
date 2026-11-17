/**
 * Live fixture builders (plan T7.3): the data.json the plugin reads back
 * unchanged, notes that classify as their kind, and the linker sample.
 */

import { describe, expect, it } from "vitest";
import { CHAPTER_CODE_PATTERN } from "../../src/core/codes";
import { DEFAULT_FOLDERS, migrate } from "../../src/core/settings";
import { classify } from "../../src/kinds/registry";
import { parseNote, tagsOf } from "../live/disk";
import {
	DATA_JSON,
	LINKED_LINES,
	LINKER_LINES,
	LIVE_FOLDERS,
	SAMPLE_WORD,
	UNLINKED_LINES,
	bookNote,
	chapterNote,
	chapterTags,
	dataFile,
	grammarNote,
	kanjiNote,
	linkerSampleNote,
	manabiData,
	nfd,
	note,
	vocabNote,
} from "../live/fixtures";

const settings = manabiData().settings;

describe("manabiData / dataFile", () => {
	it("is read back unchanged by migrate(), set up and with the short live folders", () => {
		const data = manabiData();
		expect(migrate(JSON.parse(JSON.stringify(data)))).toEqual({ newerVersion: false, data });
		expect(data.initState).toBe("done");
		expect(data.settings.folders).toEqual(LIVE_FOLDERS);
	});

	it("merges setting sections and keeps the Japanese default folders on request", () => {
		const data = manabiData({ initState: "never", folders: "default", settings: { romaji: { enabled: false } }, lastVocabType: "verb" });
		expect(data.initState).toBe("never");
		expect(data.settings.folders).toEqual(DEFAULT_FOLDERS);
		expect(data.settings.romaji).toEqual({ enabled: false, style: "doubled", kanaAssist: false });
		expect(data.ui.lastVocabType).toBe("verb");
		expect(migrate(JSON.parse(JSON.stringify(data))).data).toEqual(data);
	});

	it("overrides single folders", () => {
		expect(manabiData({ folders: { vocab: "Words" } }).settings.folders).toMatchObject({ vocab: "Words", kanji: "Kanji" });
	});

	it("is written to the plugin's data.json in the vault", () => {
		const files = dataFile({ initState: "dismissed" });
		expect(Object.keys(files)).toEqual([DATA_JSON]);
		expect(DATA_JSON).toBe(".obsidian/plugins/manabi/data.json");
		expect((JSON.parse(files[DATA_JSON] ?? "{}") as { initState: string }).initState).toBe("dismissed");
	});
});

describe("note builders", () => {
	it("writes YAML frontmatter, or none without properties", () => {
		expect(parseNote(note({ a: 1, list: ["x"] }, "body\n"))).toEqual({ frontmatter: { a: 1, list: ["x"] }, body: "\nbody\n" });
		expect(note({}, "only body")).toBe("only body");
	});

	it.each([
		["vocab", vocabNote({ title: "食べる", type: "verb", reading: "たべる", meaning: "to eat" })],
		["kanji", kanjiNote("食")],
		["grammar", grammarNote("〜ている")],
		["book", bookNote("Genki", "GK1")],
		["chapter", chapterNote("Genki", "GK1", 1)],
	])("a %s fixture classifies as its kind", (kind, [path, text]) => {
		expect(classify({ path, tags: tagsOf(parseNote(text)) }, settings)).toBe(kind);
	});

	it("puts vocab into the vocab folder with its reading as alias and the linker-include tag", () => {
		const [path, text] = vocabNote({ title: "食べる", type: "verb", reading: "たべる" });
		const parsed = parseNote(text);
		expect(path).toBe("Vocab/食べる.md");
		expect(parsed.frontmatter).toMatchObject({ tags: ["manabi/vocab/verb", "linker-include"], aliases: ["たべる"], reading: "たべる" });
		expect(parsed.body).toContain("```manabi-vocab");
	});

	it("gives chapters the tags of their book and code, as chapterTags lists them", () => {
		const [path, text] = chapterNote("Genki", "GK1", 3);
		expect(path).toBe("Books/Genki/Chapter 3.md");
		expect(tagsOf(parseNote(text))).toEqual(expect.arrayContaining(chapterTags("GK1", 3)));
		expect(chapterTags("GK1", 3)).toEqual(["manabi/book/gk1", "manabi/chapter/gk1c03"]);
	});

	it("writes the chapter code in the shape Manabi produces and its rules accept (GK1C03), so exercises can be created from it", () => {
		const props = parseNote(chapterNote("Genki", "GK1", 3)[1]).frontmatter;
		expect(props["chapter_code"]).toBe("GK1C03");
		expect(CHAPTER_CODE_PATTERN.test(String(props["chapter_code"]))).toBe(true);
	});
});

describe("linkerSampleNote", () => {
	const text = linkerSampleNote();

	it("holds every marked line once, the word in a property and the fenced line inside a code block", () => {
		for (const line of Object.values(LINKER_LINES)) expect(text.split("\n").filter((l) => l === line)).toHaveLength(1);
		expect(parseNote(text).frontmatter["topic"]).toBe(SAMPLE_WORD);
		expect(text).toContain(`\`\`\`\n${LINKER_LINES.fence}\n\`\`\``);
	});

	it("names every line either linked, unlinked or html (reported only)", () => {
		const named = new Set([...LINKED_LINES, ...UNLINKED_LINES, "html"]);
		expect([...named].sort()).toEqual(Object.keys(LINKER_LINES).sort());
		for (const line of Object.values(LINKER_LINES)) expect(line).toContain(SAMPLE_WORD);
	});

	it("starts each line with a distinct ASCII marker", () => {
		const markers = Object.values(LINKER_LINES).map((l) => l.split(" ")[0] ?? "");
		expect(new Set(markers).size).toBe(markers.length);
		for (const m of markers) expect(m).toMatch(/^[A-Z]+$/);
	});
});

describe("nfd", () => {
	it("decomposes voiced kana and leaves plain text alone", () => {
		expect(nfd("ご")).not.toBe("ご");
		expect(nfd("ご").normalize("NFC")).toBe("ご");
		expect(nfd("Vocab")).toBe("Vocab");
	});
});

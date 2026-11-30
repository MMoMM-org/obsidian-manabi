/** Example-sentence lines (PRD Feature 12). */

import { describe, expect, it } from "vitest";
import type { SentencePart } from "../../src/core/settings";
import { READING_ICON, sentenceLines, sentenceSeparators, type SentenceInput, type SentenceSettings } from "../../src/core/sentence";

const DEFAULT_ORDER: SentencePart[] = ["ja", "reading", "native", "en", "romaji"];

function settings(over: Partial<SentenceSettings> = {}): SentenceSettings {
	return {
		sentenceOrder: DEFAULT_ORDER,
		icons: { enabled: true, ja: "🇯🇵", romaji: "🎌", english: "🇬🇧", native: "🌐" },
		...over,
	};
}

function input(over: Partial<SentenceInput> = {}): SentenceInput {
	return {
		ja: "毎朝パンを食べます。",
		reading: "まいあさ パン を たべます。",
		native: "Jeden Morgen esse ich Brot.",
		en: "I eat bread every morning.",
		romaji: "maiasa pan o tabemasu.",
		includeReading: true,
		...over,
	};
}

describe("sentenceLines (AC-12.2)", () => {
	it("AC-12.2 writes the lines in sentenceOrder with the configured icons", () => {
		expect(sentenceLines(input(), settings())).toEqual([
			"🇯🇵 毎朝パンを食べます。",
			`${READING_ICON} まいあさ パン を たべます。`,
			"🌐 Jeden Morgen esse ich Brot.",
			"🇬🇧 I eat bread every morning.",
			"🎌 maiasa pan o tabemasu.",
		]);
	});

	it("uses あ as the reading icon", () => {
		expect(READING_ICON).toBe("あ");
	});

	it("follows a custom order", () => {
		const order: SentencePart[] = ["romaji", "en", "ja"];
		expect(sentenceLines(input(), settings({ sentenceOrder: order }))).toEqual([
			"🎌 maiasa pan o tabemasu.",
			"🇬🇧 I eat bread every morning.",
			"🇯🇵 毎朝パンを食べます。",
		]);
	});

	it("leaves the reading line out unless it is ticked", () => {
		expect(sentenceLines(input({ includeReading: false }), settings())).toEqual([
			"🇯🇵 毎朝パンを食べます。",
			"🌐 Jeden Morgen esse ich Brot.",
			"🇬🇧 I eat bread every morning.",
			"🎌 maiasa pan o tabemasu.",
		]);
	});

	it.each([
		["undefined", undefined],
		["empty", ""],
		["whitespace", "  \t"],
	])("omits fields that are %s", (_label, empty) => {
		const lines = sentenceLines(input({ reading: empty, native: empty, en: empty, romaji: empty }), settings());
		expect(lines).toEqual(["🇯🇵 毎朝パンを食べます。"]);
	});

	it("writes text without icons when icons are off", () => {
		expect(sentenceLines(input({ includeReading: false }), settings({ icons: { ...settings().icons, enabled: false } }))).toEqual([
			"毎朝パンを食べます。",
			"Jeden Morgen esse ich Brot.",
			"I eat bread every morning.",
			"maiasa pan o tabemasu.",
		]);
	});

	it("writes text without a prefix when one icon is empty", () => {
		const icons = { ...settings().icons, english: " " };
		expect(sentenceLines(input({ includeReading: false }), settings({ icons }))).toContain("I eat bread every morning.");
	});

	it.each(["![[jp.svg|16]]", "![](https://example.org/jp.png)"])("writes an image icon %s verbatim", (ja) => {
		const icons = { ...settings().icons, ja };
		expect(sentenceLines(input({ ja: "文。" }), settings({ icons, sentenceOrder: ["ja"] }))).toEqual([`${ja} 文。`]);
	});

	it("trims text and icons", () => {
		const icons = { ...settings().icons, ja: " JA " };
		expect(sentenceLines(input({ ja: "  文。 " }), settings({ icons, sentenceOrder: ["ja"] }))).toEqual(["JA 文。"]);
	});

	it("collapses line breaks so each part stays one line", () => {
		expect(sentenceLines(input({ en: "I eat\r\nbread." }), settings({ sentenceOrder: ["en"] }))).toEqual([
			"🇬🇧 I eat bread.",
		]);
	});

	it("writes each part once even when the order repeats it", () => {
		expect(sentenceLines(input(), settings({ sentenceOrder: ["ja", "ja"] }))).toEqual(["🇯🇵 毎朝パンを食べます。"]);
	});
});

describe("sentenceSeparators (#28)", () => {
	/** Inserts "S" between `from` and `to` of `doc` with the separators, as NoteEditor does. */
	function insert(doc: string, from: { line: number; ch: number }, to = from): string {
		const lines = doc.split("\n");
		const { before, after } = sentenceSeparators({ line: (n) => lines[n] ?? "", lineCount: lines.length }, from, to);
		const offset = (p: { line: number; ch: number }) => lines.slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.ch;
		return doc.slice(0, offset(from)) + before + "S" + after + doc.slice(offset(to));
	}

	it("adds a blank line after a filled line and before following text", () => {
		expect(insert("text\nmore", { line: 0, ch: 4 })).toBe("text\n\nS\n\nmore");
	});

	it("on an empty line between filled lines adds one line break on each side", () => {
		expect(insert("above\n\nbelow", { line: 1, ch: 0 })).toBe("above\n\nS\n\nbelow");
	});

	it("keeps existing blank lines and adds none", () => {
		expect(insert("above\n\n\n\nbelow", { line: 2, ch: 0 })).toBe("above\n\nS\n\nbelow");
	});

	it("adds nothing at the start and at the end of the note", () => {
		expect(insert("", { line: 0, ch: 0 })).toBe("S");
		expect(insert("text", { line: 0, ch: 4 })).toBe("text\n\nS");
		expect(insert("\ntext", { line: 0, ch: 0 })).toBe("S\n\ntext");
	});

	it("adds nothing directly below the frontmatter", () => {
		expect(insert("---\na: 1\n---\n", { line: 3, ch: 0 })).toBe("---\na: 1\n---\nS");
	});

	it("separates the first sentence from the heading above it", () => {
		expect(insert("## Example sentences", { line: 0, ch: 20 })).toBe("## Example sentences\n\nS");
	});

	it("splits a line at a mid-line cursor with a blank line on each side", () => {
		expect(insert("left right", { line: 0, ch: 5 })).toBe("left \n\nS\n\nright");
	});

	it("two inserts in a row leave exactly one blank line between the blocks", () => {
		const once = insert("## Example sentences\n\n## Notes", { line: 0, ch: 20 });
		expect(once).toBe("## Example sentences\n\nS\n\n## Notes");
		expect(insert(once, { line: 2, ch: 1 })).toBe("## Example sentences\n\nS\n\nS\n\n## Notes");
	});
});

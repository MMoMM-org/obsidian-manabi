/** Example-sentence lines (PRD Feature 12). */

import { describe, expect, it } from "vitest";
import type { SentencePart } from "../../src/core/settings";
import { READING_ICON, sentenceLines, type SentenceInput, type SentenceSettings } from "../../src/core/sentence";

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

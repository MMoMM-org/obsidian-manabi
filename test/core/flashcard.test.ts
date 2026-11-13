/** Card line build and replace (PRD Feature 9, SDD ADR-7). */

import { describe, expect, it } from "vitest";
import {
	DEFAULT_SEPARATORS,
	addCardLine,
	buildCardLine,
	planCard,
	hasCardLine,
	cardSeparator,
	replaceCardLine,
	type CardSeparators,
} from "../../src/core/flashcard";

const SR = "<!--SR:!2026-01-01,4,270-->";
const SEPS = [":::", ":=:"];

describe("cardSeparator", () => {
	it("defaults to ::: one way and :=: both ways", () => {
		expect(DEFAULT_SEPARATORS).toEqual({ oneWay: ":::", bothWays: ":=:" });
	});

	it.each([
		["one", undefined, ":::"],
		["both", undefined, ":=:"],
		["one", { oneWay: "::", bothWays: ":::" }, "::"],
		["both", { oneWay: "::", bothWays: ":::" }, ":::"],
	] as const)("direction %s with %o uses %s", (direction, seps: CardSeparators | undefined, expected) => {
		expect(cardSeparator(direction, seps)).toBe(expected);
	});
});

describe("buildCardLine (AC-9.1)", () => {
	it.each([
		["one", "食べる:::essen"],
		["both", "食べる:=:essen"],
	] as const)("AC-9.1 builds <front><sep><back> for direction %s", (direction, expected) => {
		expect(buildCardLine({ front: "食べる", back: "essen" }, cardSeparator(direction))).toBe(expected);
	});

	it("trims both sides", () => {
		expect(buildCardLine({ front: " 食 ", back: " eat, food " }, ":=:")).toBe("食:=:eat, food");
	});

	it("always produces exactly one line", () => {
		expect(buildCardLine({ front: "食べる\n", back: "to eat\r\nto consume" }, ":::")).toBe("食べる:::to eat to consume");
	});

	it("keeps inner spaces that are not line breaks", () => {
		expect(buildCardLine({ front: "a  b", back: "c\td" }, ":::")).toBe("a  b:::c\td");
	});
});

describe("replaceCardLine (AC-9.4)", () => {
	const body = (card: string): string => `# 食べる\n\nSome text\n\n## Flashcards\n${card}\n`;

	it("replaces the one card line and leaves every other byte", () => {
		const result = replaceCardLine(body("食べる:=:essen"), "食べる", "食べる:=:speisen", SEPS);
		expect(result).toEqual({ ok: true, value: body("食べる:=:speisen") });
	});

	it("AC-9.4 keeps <!--SR:…--> byte for byte", () => {
		const result = replaceCardLine(body(`食べる:=:essen ${SR}`), "食べる", "食べる:=:speisen", SEPS);
		expect(result).toEqual({ ok: true, value: body(`食べる:=:speisen ${SR}`) });
	});

	it.each([
		["no space", `${SR}`],
		["two spaces", `  ${SR}`],
		["trailing space", ` ${SR} `],
		["tab", `\t${SR}`],
		["text after it", ` ${SR} note`],
	])("keeps the review suffix with %s exactly", (_label, suffix) => {
		const result = replaceCardLine(`食べる:::essen${suffix}`, "食べる", "食べる:::speisen", SEPS);
		expect(result).toEqual({ ok: true, value: `食べる:::speisen${suffix}` });
	});

	it("keeps the review data when the direction changes", () => {
		const result = replaceCardLine(`x\n食べる::: essen ${SR}\ny`, "食べる", "食べる:=:essen", SEPS);
		expect(result).toEqual({ ok: true, value: `x\n食べる:=:essen ${SR}\ny` });
	});

	it("keeps CRLF line endings", () => {
		const result = replaceCardLine(`a\r\n食べる:::essen\r\nb\r\n`, "食べる", "食べる:::speisen", SEPS);
		expect(result).toEqual({ ok: true, value: `a\r\n食べる:::speisen\r\nb\r\n` });
	});

	it("keeps CRLF after a review suffix", () => {
		const result = replaceCardLine(`食べる:::essen ${SR}\r\nb`, "食べる", "食べる:::speisen", SEPS);
		expect(result).toEqual({ ok: true, value: `食べる:::speisen ${SR}\r\nb` });
	});

	it("matches the front by NFC", () => {
		const nfd = "\u304B\u3099"; // か + combining dakuten
		const result = replaceCardLine(`${nfd}っこう:::school`, "がっこう", "がっこう:::Schule", SEPS);
		expect(result).toEqual({ ok: true, value: "がっこう:::Schule" });
	});

	it("finds a line whose separator is a prefix of another", () => {
		const result = replaceCardLine("食べる:::essen", "食べる", "食べる::essen", ["::", ":::"]);
		expect(result).toEqual({ ok: true, value: "食べる::essen" });
	});

	it("ignores lines where the front is only a prefix of a longer word", () => {
		const text = "食べる物:::food\n食べる:::eat";
		expect(replaceCardLine(text, "食べる", "食べる:::essen", SEPS)).toEqual({
			ok: true,
			value: "食べる物:::food\n食べる:::essen",
		});
	});

	it("ignores the front without a separator directly after it", () => {
		const text = "食べる is a verb ::: not a card\n食べる:::eat";
		expect(replaceCardLine(text, "食べる", "食べる:::essen", SEPS)).toEqual({
			ok: true,
			value: "食べる is a verb ::: not a card\n食べる:::essen",
		});
	});

	it("ignores indented lines", () => {
		const text = "  食べる:::eat";
		expect(replaceCardLine(text, "食べる", "食べる:::essen", SEPS)).toEqual({
			ok: false,
			reason: "card-not-found",
		});
	});

	it.each([
		["no card line", "# 食べる\n\nno card here\n", "食べる"],
		["another front only", "飲む:::drink", "食べる"],
		["an empty front", ":::essen", ""],
		["no front recorded", "食べる:::essen", null],
	])("returns card-not-found for %s", (_label, text, front) => {
		expect(replaceCardLine(text, front, "食べる:::speisen", SEPS)).toEqual({
			ok: false,
			reason: "card-not-found",
		});
	});

	it("returns card-ambiguous for two matching lines and never adds a line", () => {
		const text = `食べる:::essen\n食べる:=:essen ${SR}`;
		expect(replaceCardLine(text, "食べる", "食べる:::speisen", SEPS)).toEqual({
			ok: false,
			reason: "card-ambiguous",
		});
	});

	it.each([
		["a front with a dot", "a.b", "axb:::no\na.b:::yes", "axb:::no\na.b:::new"],
		["a front with parentheses", "(x)", "x:::no\n(x):::yes", "x:::no\n(x):::new"],
	])("matches %s literally", (_label, front, text, expected) => {
		expect(replaceCardLine(text, front, `${front}:::new`, SEPS)).toEqual({ ok: true, value: expected });
	});

	it.each([
		["the literal separator", "a::*b", { ok: true, value: "a::*new" }],
		["no regex reading of the separator", "a::::b", { ok: false, reason: "card-not-found" }],
		["no regex reading of an empty repeat", "a:b", { ok: false, reason: "card-not-found" }],
	])("matches a ::* separator literally (%s)", (_label, text, expected) => {
		expect(replaceCardLine(text, "a", "a::*new", ["::*"])).toEqual(expected);
	});

	it("stays linear on a long whitespace run before the review data", () => {
		// A quadratic scan of this run takes well over 10 s and the linear walk a few ms,
		// so the loose 1 s budget survives CPU load and still catches a regression.
		const spaces = " ".repeat(200_000);
		const text = `食べる:::essen${spaces}x${spaces}${SR}`;
		const start = performance.now();
		const result = replaceCardLine(text, "食べる", "食べる:::speisen", SEPS);
		expect(performance.now() - start).toBeLessThan(1000);
		expect(result).toEqual({ ok: true, value: `食べる:::speisen${spaces}${SR}` });
	});

	it("keeps the line when there is no review data after a long whitespace run", () => {
		const text = `食べる:::essen${" ".repeat(50_000)}`;
		expect(replaceCardLine(text, "食べる", "食べる:::speisen", SEPS)).toEqual({ ok: true, value: "食べる:::speisen" });
	});

	it("matches the front after trimming", () => {
		expect(replaceCardLine("食べる:::eat", " 食べる ", "食べる:::essen", SEPS)).toEqual({
			ok: true,
			value: "食べる:::essen",
		});
	});

	it("rejects a replacement that spans several lines", () => {
		expect(() => replaceCardLine("食べる:::eat", "食べる", "a:::b\nc:::d", SEPS)).toThrow(/one line/);
	});
});

describe("hasCardLine", () => {
	it("finds a line with text before a separator, also one with an empty back", () => {
		expect(hasCardLine("intro\n食べる:=:\n", SEPS)).toBe(true);
		expect(hasCardLine(`食べる:::eat ${SR}`, SEPS)).toBe(true);
	});

	it("does not count a separator at the start of a line or a note without one", () => {
		expect(hasCardLine(":=: not a card\nplain text", SEPS)).toBe(false);
		expect(hasCardLine("", SEPS)).toBe(false);
	});
});

describe("addCardLine", () => {
	it("puts the line right below the Flashcard heading", () => {
		expect(addCardLine("a\n## Flashcard\n\n## Notes\n", "食べる:=:eat")).toBe("a\n## Flashcard\n食べる:=:eat\n\n## Notes\n");
		expect(addCardLine("a\r\n## Flashcard\r\n", "x:=:y")).toBe("a\r\n## Flashcard\r\nx:=:y\r\n");
	});

	it("adds the heading and the line at the end when there is no heading", () => {
		expect(addCardLine("body\n", "食べる:=:eat")).toBe("body\n\n## Flashcard\n食べる:=:eat\n");
		expect(addCardLine("body", "食べる:=:eat")).toBe("body\n\n## Flashcard\n食べる:=:eat\n");
		expect(addCardLine("", "x:=:y")).toBe("\n## Flashcard\nx:=:y\n");
	});

	it("adds the line after a Flashcard heading that ends the note without a line ending (CRLF and LF)", () => {
		expect(addCardLine("a\r\n## Flashcard", "x:=:y")).toBe("a\r\n## Flashcard\r\nx:=:y");
		expect(addCardLine("a\n## Flashcard", "x:=:y")).toBe("a\n## Flashcard\nx:=:y");
	});

	it("keeps a CRLF note's line ending for the added heading and line", () => {
		expect(addCardLine("body\r\n", "x:=:y")).toBe("body\r\n\r\n## Flashcard\r\nx:=:y\r\n");
	});

	it("refuses a line with a line break", () => {
		expect(() => addCardLine("", "a\nb")).toThrow(/one line/);
	});
});

describe("planCard (the one card-line decision for the edit save's write and its tag)", () => {
	it("replaces the single line of the front, keeping review data", () => {
		expect(planCard(`食べる:=:Eisen ${SR}`, "食べる", "食べる:=:Essen", SEPS)).toEqual({ kind: "replace", value: `食べる:=:Essen ${SR}` });
	});

	it("adds the line when the note has no card line at all", () => {
		expect(planCard("body\n", "食べる", "食べる:=:Essen", SEPS)).toEqual({ kind: "add", value: "body\n\n## Flashcard\n食べる:=:Essen\n" });
	});

	it("misses when another card line is there, or two match", () => {
		expect(planCard("喰う:=:x\n", "食べる", "食べる:=:Essen", SEPS)).toEqual({ kind: "miss", reason: "card-not-found" });
		expect(planCard("食べる:=:a\n食べる:::b\n", "食べる", "食べる:=:Essen", SEPS)).toEqual({ kind: "miss", reason: "card-ambiguous" });
	});
});

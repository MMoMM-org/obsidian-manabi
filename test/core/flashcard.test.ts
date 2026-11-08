/** Card line build and replace (PRD Feature 9, SDD ADR-7). */

import { describe, expect, it } from "vitest";
import {
	DEFAULT_SEPARATORS,
	buildCardLine,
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

	it.each([
		["LF", "to eat\nto consume", "to eat to consume"],
		["CRLF", "to eat\r\nto consume", "to eat to consume"],
		["spaced breaks", "to eat \n\n to consume", "to eat to consume"],
	])("always produces exactly one line (%s)", (_label, back, expected) => {
		const line = buildCardLine({ front: "食べる\n", back }, ":::");
		expect(line).toBe(`食べる:::${expected}`);
		expect(line).not.toMatch(/[\r\n]/);
	});

	it("keeps inner spaces that are not line breaks", () => {
		expect(buildCardLine({ front: "a  b", back: "c\td" }, ":::")).toBe("a  b:::c\td");
	});
});

describe("replaceCardLine (AC-9.4)", () => {
	const body = (card: string): string => `# 食べる\n\nSome text\n\n## Flashcards\n${card}\n`;

	it("replaces the one card line and leaves every other byte", () => {
		const result = replaceCardLine(body("食べる:=:essen"), "食べる", "食べる:=:speisen", SEPS);
		expect(result).toEqual({ changed: true, text: body("食べる:=:speisen") });
	});

	it("AC-9.4 keeps <!--SR:…--> byte for byte", () => {
		const result = replaceCardLine(body(`食べる:=:essen ${SR}`), "食べる", "食べる:=:speisen", SEPS);
		expect(result).toEqual({ changed: true, text: body(`食べる:=:speisen ${SR}`) });
	});

	it.each([
		["no space", `${SR}`],
		["two spaces", `  ${SR}`],
		["trailing space", ` ${SR} `],
		["tab", `\t${SR}`],
		["text after it", ` ${SR} note`],
	])("keeps the review suffix with %s exactly", (_label, suffix) => {
		const result = replaceCardLine(`食べる:::essen${suffix}`, "食べる", "食べる:::speisen", SEPS);
		expect(result).toEqual({ changed: true, text: `食べる:::speisen${suffix}` });
	});

	it("keeps the review data when the direction changes", () => {
		const result = replaceCardLine(`x\n食べる::: essen ${SR}\ny`, "食べる", "食べる:=:essen", SEPS);
		expect(result).toEqual({ changed: true, text: `x\n食べる:=:essen ${SR}\ny` });
	});

	it("keeps CRLF line endings", () => {
		const result = replaceCardLine(`a\r\n食べる:::essen\r\nb\r\n`, "食べる", "食べる:::speisen", SEPS);
		expect(result).toEqual({ changed: true, text: `a\r\n食べる:::speisen\r\nb\r\n` });
	});

	it("keeps CRLF after a review suffix", () => {
		const result = replaceCardLine(`食べる:::essen ${SR}\r\nb`, "食べる", "食べる:::speisen", SEPS);
		expect(result).toEqual({ changed: true, text: `食べる:::speisen ${SR}\r\nb` });
	});

	it("matches the front by NFC", () => {
		const nfd = "\u304B\u3099"; // か + combining dakuten
		const result = replaceCardLine(`${nfd}っこう:::school`, "がっこう", "がっこう:::Schule", SEPS);
		expect(result).toEqual({ changed: true, text: "がっこう:::Schule" });
	});

	it("finds a line whose separator is a prefix of another", () => {
		const result = replaceCardLine("食べる:::essen", "食べる", "食べる::essen", ["::", ":::"]);
		expect(result).toEqual({ changed: true, text: "食べる::essen" });
	});

	it("ignores lines where the front is only a prefix of a longer word", () => {
		const text = "食べる物:::food\n食べる:::eat";
		expect(replaceCardLine(text, "食べる", "食べる:::essen", SEPS)).toEqual({
			changed: true,
			text: "食べる物:::food\n食べる:::essen",
		});
	});

	it("ignores the front without a separator directly after it", () => {
		const text = "食べる is a verb ::: not a card\n食べる:::eat";
		expect(replaceCardLine(text, "食べる", "食べる:::essen", SEPS)).toEqual({
			changed: true,
			text: "食べる is a verb ::: not a card\n食べる:::essen",
		});
	});

	it("ignores indented lines", () => {
		const text = "  食べる:::eat";
		expect(replaceCardLine(text, "食べる", "食べる:::essen", SEPS)).toEqual({
			changed: false,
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
			changed: false,
			reason: "card-not-found",
		});
	});

	it("returns card-ambiguous for two matching lines and never adds a line", () => {
		const text = `食べる:::essen\n食べる:=:essen ${SR}`;
		expect(replaceCardLine(text, "食べる", "食べる:::speisen", SEPS)).toEqual({
			changed: false,
			reason: "card-ambiguous",
		});
	});

	it("matches the front after trimming", () => {
		expect(replaceCardLine("食べる:::eat", " 食べる ", "食べる:::essen", SEPS)).toEqual({
			changed: true,
			text: "食べる:::essen",
		});
	});

	it("rejects a replacement that spans several lines", () => {
		expect(() => replaceCardLine("食べる:::eat", "食べる", "a:::b\nc:::d", SEPS)).toThrow(/one line/);
	});
});

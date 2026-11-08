/**
 * Spaced Repetition card line (PRD Feature 9; SDD ADR-7). One line
 * `<front><sep><back>`; on rewrite the `<!--SR:…-->` review suffix is kept
 * byte for byte, and a missing or ambiguous line is never duplicated.
 */

import { nfc, oneLine } from "./text";

export interface CardSeparators {
	oneWay: string;
	bothWays: string;
}

export interface Card {
	front: string;
	back: string;
}

export type CardDirection = "one" | "both";

export type CardReplaceResult =
	| { changed: true; text: string }
	| { changed: false; reason: "card-not-found" | "card-ambiguous" };

/** Fallbacks when Spaced Repetition's settings cannot be read (AC-9.2). */
export const DEFAULT_SEPARATORS: Readonly<CardSeparators> = { oneWay: ":::", bothWays: ":=:" };

/** Start of the review data SR appends to a card line. */
const REVIEW_MARK = "<!--SR:";
const WHITESPACE = /\s/;

export function cardSeparator(direction: CardDirection, seps: CardSeparators = DEFAULT_SEPARATORS): string {
	return direction === "both" ? seps.bothWays : seps.oneWay;
}

/** Exactly one line: sides trimmed, inner line breaks folded to one space (AC-9.1). */
export function buildCardLine(card: Card, separator: string): string {
	return `${oneLine(card.front)}${separator}${oneLine(card.back)}`;
}

/**
 * Replaces the single line starting with `front` + one of `separators` by
 * `newLine`, keeping that line's review suffix and line ending (AC-9.4).
 */
export function replaceCardLine(
	text: string,
	front: string | null,
	newLine: string,
	separators: readonly string[],
): CardReplaceResult {
	if (/[\r\n]/.test(newLine)) throw new Error("A card line must be one line");
	const key = nfc(front?.trim() ?? "");
	if (key === "") return { changed: false, reason: "card-not-found" };
	const prefixes = separators.map((sep) => key + sep);
	const lines = text.split("\n");
	const hits = lines.flatMap((line, i) => (prefixes.some((p) => nfc(line).startsWith(p)) ? [i] : []));
	if (hits.length === 0) return { changed: false, reason: "card-not-found" };
	if (hits.length > 1) return { changed: false, reason: "card-ambiguous" };
	const replaced = lines.map((line, i) => (i === hits[0] ? withSuffix(line, newLine) : line));
	return { changed: true, text: replaced.join("\n") };
}

/** Keeps the old line's review data (with the whitespace before it) or its CR. */
function withSuffix(oldLine: string, newLine: string): string {
	const mark = oldLine.indexOf(REVIEW_MARK);
	if (mark === -1) return oldLine.endsWith("\r") ? `${newLine}\r` : newLine;
	let start = mark;
	// charAt(-1) is "", which ends the walk at the line start.
	while (WHITESPACE.test(oldLine.charAt(start - 1))) start--;
	return newLine + oldLine.slice(start);
}

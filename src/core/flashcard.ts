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
	| { ok: true; value: string }
	| { ok: false; reason: "card-not-found" | "card-ambiguous" };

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
	if (key === "") return { ok: false, reason: "card-not-found" };
	const prefixes = separators.map((sep) => key + sep);
	const lines = text.split("\n");
	const hits = lines.flatMap((line, i) => (prefixes.some((p) => nfc(line).startsWith(p)) ? [i] : []));
	if (hits.length === 0) return { ok: false, reason: "card-not-found" };
	if (hits.length > 1) return { ok: false, reason: "card-ambiguous" };
	const replaced = lines.map((line, i) => (i === hits[0] ? withSuffix(line, newLine) : line));
	return { ok: true, value: replaced.join("\n") };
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

const CARD_HEADING = /^##\s+Flashcard\s*$/;

/**
 * True when some line looks like a card line: text, then one of
 * `separators`. A note with such a line keeps it: Manabi never adds a
 * second card next to a line it could not match (AC-9.4).
 */
export function hasCardLine(text: string, separators: readonly string[]): boolean {
	return text.split("\n").some((line) => separators.some((sep) => line.indexOf(sep) > 0));
}

/**
 * Adds `line` as the note's card line: right below its "## Flashcard"
 * heading, else at the end under a new one (the template's layout), with
 * the note's line ending (CRLF notes stay CRLF).
 */
export function addCardLine(text: string, line: string): string {
	if (/[\r\n]/.test(line)) throw new Error("A card line must be one line");
	const crlf = text.includes("\r\n");
	const eol = crlf ? "\r\n" : "\n";
	const lines = text.split("\n");
	const heading = lines.findIndex((l) => CARD_HEADING.test(l.replace(/\r$/, "")));
	// A heading that ends the note has no line ending: give it the note's one, the card line none (as the note had).
	if (heading === lines.length - 1) return `${text}${eol}${line}`;
	if (heading !== -1) return [...lines.slice(0, heading + 1), crlf ? `${line}\r` : line, ...lines.slice(heading + 1)].join("\n");
	const base = text.endsWith("\n") || text === "" ? text : `${text}${eol}`;
	return `${base}${eol}## Flashcard${eol}${line}${eol}`;
}

export type CardPlan =
	| { kind: "replace" | "add"; value: string }
	| { kind: "miss"; reason: "card-not-found" | "card-ambiguous" };

/**
 * The card step of an edit save, decided once (the write and the flashcard
 * tag use the same plan): replace the single line of `front` (review data
 * kept), add `line` when the note has no card line at all, else a miss —
 * never a second card next to one Manabi cannot match (AC-9.4, AC-9.5).
 */
export function planCard(text: string, front: string | null, line: string, separators: readonly string[]): CardPlan {
	const result = replaceCardLine(text, front, line, separators);
	if (result.ok) return { kind: "replace", value: result.value };
	if (result.reason === "card-not-found" && !hasCardLine(text, separators)) return { kind: "add", value: addCardLine(text, line) };
	return { kind: "miss", reason: result.reason };
}

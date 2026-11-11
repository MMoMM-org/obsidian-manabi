/**
 * Book code, chapter number and code, collection code and book-folder
 * rendering (SDD Implementation Examples: Chapter numbering; AC-5.2,
 * AC-6.2, AC-6.3, AC-6.4). Stored codes are authoritative; these functions
 * only propose, validate and render. Codes compare by `nk()` keys because
 * tags hold them lowercased.
 */

import { PROP, type BookType } from "./schema";
import { nk, sanitizeFileName } from "./text";
import type { NoteSummary } from "./types";

export const BOOK_CODE_PATTERN = /^[A-Za-z0-9]{2,16}$/;
export const COLLECTION_CODE_PATTERN = /^[a-z0-9-]+$/;
/** `<book code>C<NN>`, the shape `chapterCode` produces (two or more digits). */
export const CHAPTER_CODE_PATTERN = /^[A-Za-z0-9]{2,16}C\d{2,}$/;

const BOOK_CODE_MAX = 16;
const FAMILY_CODE_POINTS = 3;
/** Used when the family has no Latin letters or digits. */
const FALLBACK_FAMILY = "Bk";
const FALLBACK_COLLECTION_CODE = "collection";
const DEFAULT_FIRST_CHAPTER = 1;

const TYPE_INITIAL: Record<BookType, string> = { study: "S", work: "W", utility: "U" };

export type CodeResult = { ok: true; value: string } | { ok: false; reason: "pattern" | "duplicate" };
export type FolderResult = { ok: true; value: string } | { ok: false; reason: "absolute" | "parent" | "empty" };

export interface BookCodeInput {
	family: string;
	type: BookType;
	level: string;
}

const ALNUM = /[A-Za-z0-9]/gu;
const DIGIT = /[0-9]/gu;
const DIGIT_CHAR = /[0-9]/;
const COMBINING_MARK = /\p{M}/gu;
const NON_CODE_RUN = /[^a-z0-9]+/g;
/** Runs are collapsed to one `-` first, so each edge holds at most one. */
const EDGE_HYPHENS = /^-|-$/g;
const ABSOLUTE_PATH = /^(?:[\\/]|[A-Za-z]:)/;
const PATH_SEPARATOR = /[\\/]/;
const TRAILING_SEPARATORS = /[\\/]+$/;
const PLACEHOLDER = /\{([^{}]+)\}/g;

function keySet(codes: Iterable<string>): Set<string> {
	return new Set(Array.from(codes, nk));
}

/** Bijective base-26: 1 → A, 26 → Z, 27 → AA. */
export function alphaSuffix(n: number): string {
	let out = "";
	for (let rest = n; rest > 0; rest = Math.floor((rest - 1) / 26)) {
		out = String.fromCharCode(65 + ((rest - 1) % 26)) + out;
	}
	return out;
}

/** Level initial plus level digits, without repeating a leading digit: "Vol 1" → V1, "12" → 12. */
function levelPart(level: string): string {
	const initial = (level.match(ALNUM) ?? [""])[0].toUpperCase();
	const digits = (level.match(DIGIT) ?? []).join("");
	return DIGIT_CHAR.test(initial) ? digits : initial + digits;
}

function bookCodeBase(input: BookCodeInput): string {
	const family = (input.family.match(ALNUM) ?? []).slice(0, FAMILY_CODE_POINTS).join("") || FALLBACK_FAMILY;
	return family + TYPE_INITIAL[input.type] + levelPart(input.level);
}

/** A free code at once (AC-6.2): base, then base + A…Z, AA … until unused. */
export function proposeBookCode(input: BookCodeInput, existing: Iterable<string>): string {
	const taken = keySet(existing);
	const base = bookCodeBase(input);
	for (let n = 0; ; n++) {
		const suffix = alphaSuffix(n);
		const candidate = base.slice(0, BOOK_CODE_MAX - suffix.length) + suffix;
		if (!taken.has(nk(candidate))) return candidate;
	}
}

function validateCode(code: string, pattern: RegExp, existing: Iterable<string>): CodeResult {
	if (!pattern.test(code)) return { ok: false, reason: "pattern" };
	if (keySet(existing).has(nk(code))) return { ok: false, reason: "duplicate" };
	return { ok: true, value: code };
}

/** A manually typed book code; a duplicate is an error at the field (AC-6.2). */
export function validateBookCode(code: string, existing: Iterable<string>): CodeResult {
	return validateCode(code, BOOK_CODE_PATTERN, existing);
}

export function validateCollectionCode(code: string, existing: Iterable<string>): CodeResult {
	return validateCode(code, COLLECTION_CODE_PATTERN, existing);
}

/** Lowercase ASCII letters, digits and hyphens from the title, `-2`, `-3` … on collision (AC-5.2). */
export function suggestCollectionCode(title: string, existing: Iterable<string>): string {
	const base =
		title
			.normalize("NFD")
			.replace(COMBINING_MARK, "")
			.toLowerCase()
			.replace(NON_CODE_RUN, "-")
			.replace(EDGE_HYPHENS, "") || FALLBACK_COLLECTION_CODE;
	const taken = keySet(existing);
	if (!taken.has(base)) return base;
	let n = 2;
	while (taken.has(`${base}-${n}`)) n++;
	return `${base}-${n}`;
}

/** A finite number from a number or numeric string ("3" → 3); stored data is mixed. */
function toNumber(v: unknown): number | undefined {
	if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
	if (typeof v !== "string" || v.trim() === "") return undefined;
	const n = Number(v);
	return Number.isFinite(n) ? n : undefined;
}

function chapterNumbers(chapters: readonly NoteSummary[]): number[] {
	return chapters.map((c) => toNumber(c.props[PROP.chapterNo])).filter((n): n is number => n !== undefined);
}

/** Max existing + 1, else the book's stored `next_chapter`, else 1 (AC-6.4). */
export function nextChapterDefault(book: NoteSummary, chapters: readonly NoteSummary[]): number {
	const nums = chapterNumbers(chapters);
	if (nums.length > 0) return Math.max(...nums) + 1;
	return toNumber(book.props[PROP.nextChapter]) ?? DEFAULT_FIRST_CHAPTER;
}

/** The book's `next_chapter` after chapter `created` exists: max(existing ∪ {created}) + 1. */
export function nextChapterAfterCreate(chapters: readonly NoteSummary[], created: number): number {
	return Math.max(created, ...chapterNumbers(chapters)) + 1;
}

/** `<book code>C<NN>`. */
export function chapterCode(bookCode: string, n: number): string {
	return `${bookCode}C${String(n).padStart(2, "0")}`;
}

/** `<book code>C<NN> - <title>` (AC-6.4 preview). */
export function chapterTitle(bookCode: string, n: number, title: string): string {
	return `${chapterCode(bookCode, n)} - ${title}`;
}

/**
 * Renders a folder pattern such as `{family}/{level}` (AC-6.3). Each segment is
 * substituted, then sanitised on its own, so a `/` inside a value never adds a
 * level. Unknown placeholders stay as written. Absolute patterns, `.`/`..`
 * and empty segments are rejected.
 */
export function renderFolderPattern(pattern: string, values: Readonly<Record<string, string>>): FolderResult {
	if (ABSOLUTE_PATH.test(pattern)) return { ok: false, reason: "absolute" };
	const segments: string[] = [];
	for (const raw of pattern.replace(TRAILING_SEPARATORS, "").split(PATH_SEPARATOR)) {
		const rendered = raw.replace(PLACEHOLDER, (whole, key: string) =>
			Object.prototype.hasOwnProperty.call(values, key) ? (values[key] ?? "") : whole,
		);
		const trimmed = rendered.trim();
		if (trimmed === "." || trimmed === "..") return { ok: false, reason: "parent" };
		const clean = sanitizeFileName(rendered);
		if (!clean.ok) return { ok: false, reason: "empty" };
		segments.push(clean.value);
	}
	return { ok: true, value: segments.join("/") };
}

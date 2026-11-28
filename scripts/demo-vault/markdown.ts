/**
 * Line helpers of the demo-vault build: fenced code blocks (also inside
 * callouts) and callouts. Dev-only; never bundled.
 */

const FENCE_OPEN = /^(?:>\s?)*\s*(?:```+|~~~+)/;
const FENCE_CLOSE = /^(?:>\s?)*\s*(?:```+|~~~+)\s*$/;
const CALLOUT_START = /^>\s?\[!([^\]]+)\]([+-]?)[ \t]*(.*)$/;
const QUOTED = /^>/;
const QUOTE_MARK = /^>\s?/;

export interface Callout {
	/** First and last line index, inclusive. */
	start: number;
	end: number;
	type: string;
	fold: string;
	title: string;
	/** The lines after the title, without the quote mark. */
	body: string[];
}

/** Index of the line that closes the fence opened at `start`; the last line when it is not closed. */
function fenceEnd(lines: readonly string[], start: number): number {
	for (let i = start + 1; i < lines.length; i++) if (FENCE_CLOSE.test(lines[i] ?? "")) return i;
	return lines.length - 1;
}

/** True for every line that belongs to a fenced code block, fences included. */
export function fenceMask(lines: readonly string[]): boolean[] {
	const mask = lines.map(() => false);
	for (let i = 0; i < lines.length; i++) {
		if (!FENCE_OPEN.test(lines[i] ?? "")) continue;
		const end = fenceEnd(lines, i);
		for (let j = i; j <= end; j++) mask[j] = true;
		i = end;
	}
	return mask;
}

/** A fence line after quote or callout prefixes: up to 3 spaces of indent, a run of 3+ backticks or tildes, the rest. */
const FENCE_LINE = /^(?:>\s?)*( {0,3})(`{3,}|~{3,})(.*)$/;

interface Fence {
	char: string;
	length: number;
	/** Opened inside a quote or callout: the first line without a `>` ends it. */
	quoted: boolean;
}

/** The fence a line opens per CommonMark (a backtick fence's info string has no backtick), or null. */
function fenceOpener(line: string): Fence | null {
	const m = FENCE_LINE.exec(line);
	const run = m?.[2] ?? "";
	if (run === "" || (run.startsWith("`") && (m?.[3] ?? "").includes("`"))) return null;
	return { char: run.charAt(0), length: run.length, quoted: QUOTED.test(line) };
}

/** True when `line` closes `open`: the same character, at least as long, nothing but whitespace after it. */
function closesFence(line: string, open: Fence): boolean {
	const m = FENCE_LINE.exec(line);
	const run = m?.[2] ?? "";
	return run.startsWith(open.char) && run.length >= open.length && (m?.[3] ?? "").trim() === "";
}

/**
 * Like `fenceMask`, but with CommonMark's opener and closer rules; an
 * unclosed fence runs to the end, or, opened in a quote or callout, to the
 * last quoted line. For the guards' note scan, which must not blank prose;
 * `fenceMask` stays as the build's cleanup and links use it.
 */
export function strictFenceMask(lines: readonly string[]): boolean[] {
	const mask = lines.map(() => false);
	let open: Fence | null = null;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (open?.quoted === true && !QUOTED.test(line)) open = null;
		if (open === null) {
			open = fenceOpener(line);
			mask[i] = open !== null;
			continue;
		}
		mask[i] = true;
		if (closesFence(line, open)) open = null;
	}
	return mask;
}

/** Callouts outside fences, each with its quoted continuation lines. */
export function callouts(lines: readonly string[]): Callout[] {
	const mask = fenceMask(lines);
	const found: Callout[] = [];
	for (let i = 0; i < lines.length; i++) {
		const m = mask[i] ? null : CALLOUT_START.exec(lines[i] ?? "");
		if (m === null) continue;
		let end = i;
		while (end + 1 < lines.length && QUOTED.test(lines[end + 1] ?? "")) end++;
		const body = lines.slice(i + 1, end + 1).map((l) => l.replace(QUOTE_MARK, "").trimEnd());
		found.push({ start: i, end, type: (m[1] ?? "").toLowerCase(), fold: m[2] ?? "", title: (m[3] ?? "").trim(), body });
		i = end;
	}
	return found;
}

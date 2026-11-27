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
export function fenceEnd(lines: readonly string[], start: number): number {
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

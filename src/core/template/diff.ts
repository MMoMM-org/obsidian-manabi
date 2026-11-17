/**
 * Line diff for "View differences" (PRD AC-16.3). One side is the user's vault
 * file, so the work is bounded: common prefix and suffix are trimmed, the
 * middle uses Myers' O((n+m)·D) shortest edit script on typed arrays, and when
 * its trace would exceed `MAX_CELLS` the middle is shown as delete-all then
 * add-all.
 */

import type { DiffLine } from "../types";

/** Upper bound on stored trace cells (about 16 MB of Int32). */
const MAX_CELLS = 4_000_000;

function lines(text: string): string[] {
	if (text === "") return [];
	const all = text.replace(/\r\n/g, "\n").split("\n");
	if (all[all.length - 1] === "") all.pop();
	return all;
}

function coarse(a: readonly string[], b: readonly string[]): DiffLine[] {
	return [...a.map((text): DiffLine => ({ op: "del", text })), ...b.map((text): DiffLine => ({ op: "add", text }))];
}

/** Myers forward pass with a stored trace; `null` when the budget is exhausted. */
function myers(a: readonly string[], b: readonly string[]): DiffLine[] | null {
	const n = a.length;
	const m = b.length;
	const max = n + m;
	const offset = max + 1;
	const v = new Int32Array(2 * max + 3);
	const trace: Int32Array[] = [];
	for (let d = 0; d <= max; d++) {
		if ((d + 1) * v.length > MAX_CELLS) return null;
		trace.push(v.slice());
		for (let k = -d; k <= d; k += 2) {
			const down = k === -d || (k !== d && (v[offset + k - 1] as number) < (v[offset + k + 1] as number));
			let x = down ? (v[offset + k + 1] as number) : (v[offset + k - 1] as number) + 1;
			let y = x - k;
			while (x < n && y < m && a[x] === b[y]) {
				x++;
				y++;
			}
			v[offset + k] = x;
			if (x >= n && y >= m) return backtrack(a, b, trace, offset, d);
		}
	}
	return null;
}

function backtrack(a: readonly string[], b: readonly string[], trace: Int32Array[], offset: number, last: number): DiffLine[] {
	const out: DiffLine[] = [];
	let x = a.length;
	let y = b.length;
	for (let d = last; d > 0; d--) {
		const v = trace[d] as Int32Array;
		const k = x - y;
		const down = k === -d || (k !== d && (v[offset + k - 1] as number) < (v[offset + k + 1] as number));
		const prevK = down ? k + 1 : k - 1;
		const prevX = v[offset + prevK] as number;
		const prevY = prevX - prevK;
		while (x > prevX && y > prevY) {
			y--;
			out.push({ op: "same", text: a[--x] as string });
		}
		if (down) out.push({ op: "add", text: b[--y] as string });
		else out.push({ op: "del", text: a[--x] as string });
	}
	while (x > 0) out.push({ op: "same", text: a[--x] as string });
	return out.reverse();
}

/** Within each run of changes, deletions come first. */
function delsFirst(diff: DiffLine[]): DiffLine[] {
	const out: DiffLine[] = [];
	let adds: DiffLine[] = [];
	for (const line of diff) {
		if (line.op === "add") {
			adds.push(line);
			continue;
		}
		if (line.op === "same") {
			out.push(...adds);
			adds = [];
		}
		out.push(line);
	}
	return [...out, ...adds];
}

export function lineDiff(before: string, after: string): DiffLine[] {
	const a = lines(before);
	const b = lines(after);
	let start = 0;
	while (start < a.length && start < b.length && a[start] === b[start]) start++;
	let endA = a.length;
	let endB = b.length;
	while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
		endA--;
		endB--;
	}
	const midA = a.slice(start, endA);
	const midB = b.slice(start, endB);
	const middle = myers(midA, midB) ?? coarse(midA, midB);
	const same = (text: string): DiffLine => ({ op: "same", text });
	return [...a.slice(0, start).map(same), ...delsFirst(middle), ...a.slice(endA).map(same)];
}

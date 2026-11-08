/** Line diff for "View differences" (PRD AC-16.3): longest common subsequence. */

import type { DiffLine } from "../types";

function lines(text: string): string[] {
	if (text === "") return [];
	const all = text.replace(/\r\n/g, "\n").split("\n");
	if (all[all.length - 1] === "") all.pop();
	return all;
}

/** Deletions come before additions at each change. Templates are small, so O(n·m) is fine. */
export function lineDiff(before: string, after: string): DiffLine[] {
	const a = lines(before);
	const b = lines(after);
	/** `lcs[i][j]` = length of the LCS of `a[i..]` and `b[j..]`. */
	const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	const at = (i: number, j: number): number => lcs[i]?.[j] ?? 0;
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			(lcs[i] as number[])[j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
		}
	}
	const out: DiffLine[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i] === b[j]) {
			out.push({ op: "same", text: a[i] as string });
			i++;
			j++;
		} else if (j >= b.length || (i < a.length && at(i + 1, j) >= at(i, j + 1))) {
			out.push({ op: "del", text: a[i++] as string });
		} else {
			out.push({ op: "add", text: b[j++] as string });
		}
	}
	return out;
}

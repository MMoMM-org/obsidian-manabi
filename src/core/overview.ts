/**
 * Home and side-panel overview (SDD F14, AC-14.1): counts per kind, recently
 * modified study notes and the last chapter (chapter tag of the most recently
 * modified study note, Decisions Log 2026-11-07). Study notes are every kind
 * except the structural book and chapter notes.
 */

import { KIND_IDS } from "./schema";
import type { KindId, NoteSummary } from "./types";

export const RECENT_LIMIT = 10;

const STRUCTURAL_KINDS: readonly KindId[] = ["book", "chapter"];

export interface Overview {
	counts: Record<KindId, number>;
	/** Study notes, newest first, at most RECENT_LIMIT. */
	recent: NoteSummary[];
	/** Code from the `R/chapter/<code>` tag, or null. */
	lastChapterCode: string | null;
	/** The study note the last chapter comes from, or null. */
	lastChapterNote: NoteSummary | null;
	/** No Manabi note exists. */
	empty: boolean;
}

function isStudyNote(n: NoteSummary): boolean {
	return n.kind !== null && !STRUCTURAL_KINDS.includes(n.kind);
}

function newestFirst(a: NoteSummary, b: NoteSummary): number {
	if (a.mtime !== b.mtime) return b.mtime - a.mtime;
	return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

function chapterCodeOf(n: NoteSummary, prefix: string): string | null {
	const tag = n.tags.find((t) => t.startsWith(prefix) && t.length > prefix.length);
	return tag === undefined ? null : tag.slice(prefix.length);
}

export function buildOverview(notes: readonly NoteSummary[], tagRoot: string): Overview {
	const counts = Object.fromEntries(KIND_IDS.map((k) => [k, 0])) as Record<KindId, number>;
	for (const n of notes) if (n.kind !== null) counts[n.kind] += 1;

	const study = notes.filter(isStudyNote).sort(newestFirst);
	const prefix = `${tagRoot}/chapter/`;
	let lastChapterCode: string | null = null;
	let lastChapterNote: NoteSummary | null = null;
	for (const n of study) {
		lastChapterCode = chapterCodeOf(n, prefix);
		if (lastChapterCode === null) continue;
		lastChapterNote = n;
		break;
	}

	return {
		counts,
		recent: study.slice(0, RECENT_LIMIT),
		lastChapterCode,
		lastChapterNote,
		empty: notes.every((n) => n.kind === null),
	};
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function sameDay(a: Date, b: Date): boolean {
	return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function twoDigits(n: number): string {
	return String(n).padStart(2, "0");
}

/**
 * When a note changed, in local time (mockups/index.html: Home):
 * `today 09:12`, `yesterday`, `4 Nov`, or `31 Dec 2025` in another year.
 */
export function changedLabel(mtime: number, now: number): string {
	const when = new Date(mtime);
	const today = new Date(now);
	if (sameDay(when, today)) return `today ${twoDigits(when.getHours())}:${twoDigits(when.getMinutes())}`;
	const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
	if (sameDay(when, yesterday)) return "yesterday";
	const day = `${when.getDate()} ${MONTHS[when.getMonth()] ?? ""}`;
	return when.getFullYear() === today.getFullYear() ? day : `${day} ${when.getFullYear()}`;
}

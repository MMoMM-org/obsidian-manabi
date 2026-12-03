/**
 * Where the target strip sits relative to its word (spec 005 T5.1, #46):
 * above the word's first line box or below its last one, a few pixels away,
 * inside the window. Pure, so the live placement checks are unit-tested.
 */

import type { Box } from "./page";

export interface StripPlacement {
	/** Above the first line box, below the last, or attached to neither. */
	side: "above" | "below" | "detached";
	line: "first" | "last" | null;
	/** Pixels between the strip and the line box it is attached to; for a detached strip the smaller distance to either. */
	gap: number;
	/** The whole strip lies inside the window. */
	inViewport: boolean;
}

/** Sub-pixel layout rounding allowed at every edge. */
const ROUNDING_PX = 1;
/** The strip keeps 4 px from the word (`STRIP_GAP_PX`); this leaves room for rounding and line-height padding. */
export const MAX_STRIP_GAP_PX = 8;

const bottomOf = (b: Box) => b.y + b.height;
const rightOf = (b: Box) => b.x + b.width;

/** Places `strip` against the word's line boxes (`getClientRects`, any order) in a window of `viewport`'s size. */
export function stripPlacement(strip: Box, lines: readonly Box[], viewport: { width: number; height: number }, maxGap = MAX_STRIP_GAP_PX): StripPlacement {
	if (lines.length === 0) throw new Error("The word has no line boxes");
	const first = lines.reduce((a, b) => (b.y < a.y ? b : a));
	const last = lines.reduce((a, b) => (bottomOf(b) > bottomOf(a) ? b : a));
	const above = first.y - bottomOf(strip);
	const below = strip.y - bottomOf(last);
	const attached = (gap: number) => gap >= -ROUNDING_PX && gap <= maxGap + ROUNDING_PX;
	const inViewport = strip.x >= -ROUNDING_PX && strip.y >= -ROUNDING_PX && rightOf(strip) <= viewport.width + ROUNDING_PX && bottomOf(strip) <= viewport.height + ROUNDING_PX;
	if (attached(above)) return { side: "above", line: "first", gap: above, inViewport };
	if (attached(below)) return { side: "below", line: "last", gap: below, inViewport };
	return { side: "detached", line: null, gap: Math.min(Math.abs(above), Math.abs(below)), inViewport };
}

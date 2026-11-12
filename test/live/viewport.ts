/**
 * Viewport fitting of the screenshot run (plan T7.3): forms, notes, the
 * settings list, the side panel and dialogs scroll below 800 px (desktop) or
 * 844 px (phone). Before a capture the viewport grows by how far the real
 * content runs past its scroller (the bottom of its last laid-out text or
 * media, not scrollHeight: Obsidian's scroll-past-end padding grows with the
 * viewport), up to Chromium's capture limit; content beyond that is captured
 * in tiles by scrolling the scroller. The viewport is reset afterwards.
 */

/** Tallest capture Chromium renders, in device pixels (its texture limit is 16384). */
export const MAX_CAPTURE_DEVICE_PX = 16_000;

/** Room kept below the last content, in CSS px. */
export const CONTENT_MARGIN_PX = 16;

/** One scroller of the capture window as the page measured it (scrollOverflowSnippet in page.ts). */
export interface ScrollerExtent {
	/** Bottom of its last laid-out text or media, from the top of its scrolled content, in CSS px. */
	content: number;
	/** Its visible height (clientHeight). */
	client: number;
}

/** The tallest viewport, in CSS px, for a device: the capture limit over its pixel ratio. */
export function viewportCap({ deviceScaleFactor }: { deviceScaleFactor: number }): number {
	const ratio = Number.isFinite(deviceScaleFactor) && deviceScaleFactor > 0 ? deviceScaleFactor : 1;
	return Math.floor(MAX_CAPTURE_DEVICE_PX / ratio);
}

/** How far a scroller's content (plus the margin) runs past its box; 0 when it fits. */
export function overflowOf({ content, client }: ScrollerExtent, margin = CONTENT_MARGIN_PX): number {
	const over = content + margin - client;
	return Number.isFinite(over) && over > 0 ? Math.ceil(over) : 0;
}

/** Overflows of at most this many px are rounding, not content. */
const SLACK_PX = 1;

/**
 * The viewport height that shows the largest overflow in full: `current`
 * plus the largest overflow, at least `base`, at most `cap`.
 */
export function fitViewportHeight(current: number, overflows: readonly number[], { base, cap }: { base: number; cap: number }): { height: number; capped: boolean } {
	const extra = Math.max(0, ...overflows.filter((o) => Number.isFinite(o) && o > SLACK_PX));
	const wanted = Math.max(base, Math.ceil(current + extra));
	return wanted > cap ? { height: cap, capped: true } : { height: wanted, capped: false };
}

/**
 * The scroll positions of the tiles that show all of a scroller's content:
 * 0, then one visible height further each, the last one ending at the
 * content's end (overlapping the one before rather than leaving a gap).
 */
export function tileOffsets(extent: ScrollerExtent, margin = CONTENT_MARGIN_PX): number[] {
	const { client } = extent;
	const total = Math.ceil(extent.content + margin);
	if (!(client > 0) || total <= client) return [0];
	const offsets: number[] = [];
	for (let top = 0; top + client < total; top += client) offsets.push(top);
	offsets.push(total - client);
	return offsets.filter((top, i) => i === 0 || top > (offsets[i - 1] ?? 0));
}

/**
 * The scroller to capture in tiles after the viewport was fitted: the
 * scrollable one with the most content left over; null when all fits.
 * Throws when content overflows but nothing there can scroll (it would be
 * cut off silently).
 */
export function pickTileScroller<T extends ScrollerExtent & { index: number; scrollable: boolean }>(scrollers: readonly T[]): T | null {
	const over = scrollers.filter((s) => overflowOf(s) > SLACK_PX).sort((a, b) => overflowOf(b) - overflowOf(a));
	if (over.length === 0) return null;
	const pick = over.find((s) => s.scrollable);
	if (pick === undefined) throw new Error(`The content overflows by ${overflowOf(over[0] as T)} px, but no scroller there can scroll; it would be cut off`);
	return pick;
}

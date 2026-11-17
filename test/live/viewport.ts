/**
 * Viewport fitting of the screenshot run (plan T7.3): forms, notes, the
 * settings list, the side panel and dialogs scroll below the base viewport
 * (1200 px desktop, 844 px phone). Before a capture the viewport grows by how far the real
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

/**
 * How much a scroller must grow to show its content with the margin below
 * it; 0 when the content is inside its box. The margin applies only to
 * content that runs out, so a box its content fills exactly (a background
 * panel) does not grow the viewport on every pass.
 */
export function overflowOf({ content, client }: ScrollerExtent, margin = CONTENT_MARGIN_PX): number {
	if (!Number.isFinite(content) || !Number.isFinite(client) || content <= client + SLACK_PX) return 0;
	return Math.ceil(content + margin - client);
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

/** A measured scroller with what tiling needs: its number, whether it scrolls, the nearest measured scroller around it. */
export interface TileCandidate extends ScrollerExtent {
	index: number;
	scrollable: boolean;
	parent: number | null;
	/** False when the box does not clip its content (overflow visible): content past it still shows. Unknown counts as clipping. */
	clips?: boolean;
	/** tag.classes, for the error message. */
	el?: string;
}

/** Content past the box by more than the rounding slack; the growth margin does not count here. */
const cutOff = (s: ScrollerExtent): number => (s.content > s.client + SLACK_PX ? Math.ceil(s.content - s.client) : 0);

/** True when `a` is `b`, or one encloses the other (by the measured parent chain). */
function related<T extends TileCandidate>(a: T, b: T, all: readonly T[]): boolean {
	const chain = (s: T): number[] => {
		const out: number[] = [];
		for (let p: number | null = s.index; p !== null; p = all.find((x) => x.index === p)?.parent ?? null) out.push(p);
		return out;
	};
	return chain(a).includes(b.index) || chain(b).includes(a.index);
}

/**
 * The scroller to capture in tiles after the viewport was fitted: the
 * scrollable one with the most content cut off, and the other cut-off
 * scrollers not nested with it (for the log); null when all shows. A box
 * that does not clip (overflow visible) cuts nothing off. Throws, naming
 * the element, when content is cut off but nothing there can scroll.
 */
export function pickTileScroller<T extends TileCandidate>(scrollers: readonly T[]): { scroller: T; others: T[] } | null {
	const over = scrollers.filter((s) => s.clips !== false && cutOff(s) > 0).sort((a, b) => cutOff(b) - cutOff(a));
	if (over.length === 0) return null;
	const scroller = over.find((s) => s.scrollable);
	if (scroller === undefined) {
		const worst = over[0] as T;
		throw new Error(`${worst.el ?? "The content"} overflows by ${cutOff(worst)} px, but no scroller there can scroll; it would be cut off`);
	}
	return { scroller, others: over.filter((s) => !related(s, scroller, scrollers)) };
}

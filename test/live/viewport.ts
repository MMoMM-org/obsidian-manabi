/**
 * Viewport fitting of the screenshot run (plan T7.3): forms, notes, the
 * settings list, the side panel and dialogs scroll below 800 px (desktop) or
 * 844 px (phone). Before a capture the viewport grows by the largest
 * overflow of those scrollers (scrollHeight − clientHeight), up to a cap
 * per device, and is reset to the base size afterwards.
 */

import type { Device } from "./mockups";

/** Tallest capture per device, in CSS px (a 500 KB note would otherwise grow without end). */
export const VIEWPORT_CAP: Record<Device, number> = { desktop: 4_000, mobile: 3_000 };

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

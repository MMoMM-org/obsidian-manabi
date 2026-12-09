/**
 * A computed CSS colour as `#rrggbb` (spec 006, SDD Implementation Gotchas
 * "Colour control"): the colour picker needs a hex value, while
 * `getComputedStyle` gives `rgb()` / `rgba()` for plain colours and
 * `color(srgb …)` for `color-mix()` results (Chromium). Alpha is dropped.
 */

/** One unsigned CSS number: digits with at most one decimal point ("1.2.3" does not match). */
const NUM = String.raw`(?:\d+(?:\.\d*)?|\.\d+)`;
const CHANNEL = `(${NUM})`;
const ALPHA = String.raw`(?:\s*[,/]\s*${NUM}%?)?`;
// Percentage channels (`rgb(50% 20% 10%)`) are intentionally not matched: computed styles never use them, so they return null.
const RGB = new RegExp(String.raw`^rgba?\(\s*${CHANNEL}[\s,]+${CHANNEL}[\s,]+${CHANNEL}${ALPHA}\s*\)$`);
const SRGB = new RegExp(String.raw`^color\(\s*srgb\s+${CHANNEL}\s+${CHANNEL}\s+${CHANNEL}(?:\s*/\s*${NUM}%?)?\s*\)$`);

/** `#rrggbb` for an `rgb()`, `rgba()` or `color(srgb …)` value; null for anything else. */
export function cssColourToHex(value: string): string | null {
	const text = value.trim();
	const rgb = RGB.exec(text);
	if (rgb) return toHex([rgb[1], rgb[2], rgb[3]].map(Number));
	const srgb = SRGB.exec(text);
	if (srgb) return toHex([srgb[1], srgb[2], srgb[3]].map((channel) => Number(channel) * 255));
	return null;
}

function toHex(channels: number[]): string {
	return `#${channels.map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, "0")).join("")}`;
}

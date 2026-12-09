/**
 * A computed CSS colour as `#rrggbb` (spec 006, SDD Implementation Gotchas
 * "Colour control"): the colour picker needs a hex value, while
 * `getComputedStyle` gives `rgb()` / `rgba()` for plain colours and
 * `color(srgb …)` for `color-mix()` results (Chromium). Alpha is dropped.
 */

const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/;
const SRGB = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*[\d.]+%?\s*)?\)$/;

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

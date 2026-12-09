/**
 * Contrast of the live word type contrast check (spec 006 T5.2; SDD Quality
 * Requirements, ADR-3: default colours ≥ 4.5:1 in a note and inside a
 * callout, light and dark). Pure: it reads colours as `getComputedStyle`
 * reports them (`rgb()`, `rgba()`, `color(srgb …)` for `color-mix()`
 * results), resolves the background behind translucent layers (a callout
 * tints the note with `rgba(var(--callout-color), 0.1)`) and computes the
 * WCAG 2 contrast ratio with the relative luminance of theme.ts.
 */

import { luminance, parseRgb, type Rgba } from "./theme";

/** WCAG 2.2 AA, 1.4.3: normal text. */
export const MIN_TEXT_CONTRAST = 4.5;

const NUM = String.raw`[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?`;
const SRGB = new RegExp(String.raw`^color\(\s*srgb\s+(${NUM})\s+(${NUM})\s+(${NUM})(?:\s*/\s*(${NUM})(%)?)?\s*\)$`, "i");
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `rgb()`, `rgba()`, `color(srgb …)` (channels 0–1), `#rgb`, `#rrggbb` or `transparent` as 0–255 channels and alpha 0–1; null for anything else. */
export function parseCssColour(css: string): Rgba | null {
	const text = css.trim();
	if (text.toLowerCase() === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
	const rgb = parseRgb(text);
	if (rgb !== null) return rgb;
	const srgb = SRGB.exec(text);
	if (srgb !== null) {
		const alpha = srgb[4] === undefined ? 1 : Number(srgb[4]) / (srgb[5] === "%" ? 100 : 1);
		return { r: Number(srgb[1]) * 255, g: Number(srgb[2]) * 255, b: Number(srgb[3]) * 255, a: alpha };
	}
	const hex = HEX.exec(text)?.[1];
	if (hex === undefined) return null;
	const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
	return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16), a: 1 };
}

/** `top` painted over `bottom` (source-over). */
export function blend(top: Rgba, bottom: Rgba): Rgba {
	const a = top.a + bottom.a * (1 - top.a);
	if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
	const channel = (t: number, b: number): number => (t * top.a + b * bottom.a * (1 - top.a)) / a;
	return { r: channel(top.r, bottom.r), g: channel(top.g, bottom.g), b: channel(top.b, bottom.b), a };
}

/**
 * The opaque colour behind an element, from the computed background colours
 * of the element and its ancestors, innermost first: the first opaque layer
 * with every translucent layer inside it painted over it.
 */
export function effectiveBackground(layers: readonly string[]): Rgba {
	const parsed = layers.map((css, i) => {
		const colour = parseCssColour(css);
		if (colour === null) throw new Error(`Unreadable background colour ${JSON.stringify(css)} (layer ${i})`);
		return colour;
	});
	const opaque = parsed.findIndex((c) => c.a >= 1);
	if (opaque < 0) throw new Error(`No opaque background among ${JSON.stringify(layers)}`);
	let result = parsed[opaque] as Rgba;
	for (let i = opaque - 1; i >= 0; i--) result = blend(parsed[i] as Rgba, result);
	return result;
}

/** WCAG 2 contrast ratio (1–21) of `text` on the opaque `background`; a translucent text colour is painted over the background first. */
export function contrastRatio(text: Rgba, background: Rgba): number {
	if (background.a < 1) throw new Error(`contrastRatio needs an opaque background, got alpha ${background.a}`);
	const fg = text.a < 1 ? blend(text, background) : text;
	const [hi, lo] = [luminance(fg), luminance(background)].sort((x, y) => y - x) as [number, number];
	return (hi + 0.05) / (lo + 0.05);
}

/** `color-mix(in srgb, a <weight>, b)` for opaque colours. */
export function mixSrgb(a: Rgba, b: Rgba, weightOfA: number): Rgba {
	if (weightOfA < 0 || weightOfA > 1) throw new Error(`mixSrgb weight must be 0–1, got ${weightOfA}`);
	const mix = (x: number, y: number): number => x * weightOfA + y * (1 - weightOfA);
	return { r: mix(a.r, b.r), g: mix(a.g, b.g), b: mix(a.b, b.b), a: mix(a.a, b.a) };
}

/** The largest difference of one channel (0–255): rounding of computed colours stays within 1–2. */
export function colourDistance(a: Rgba, b: Rgba): number {
	return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

/** `#rrggbb`, alpha dropped, for messages. */
export function hexOf({ r, g, b }: Rgba): string {
	return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("")}`;
}

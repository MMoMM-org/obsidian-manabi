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
const OK_COMPONENT = String.raw`(?:${NUM}(?:%|deg)?|none)`;
const OKLCH = new RegExp(String.raw`^oklch\(\s*(${OK_COMPONENT})\s+(${OK_COMPONENT})\s+(${OK_COMPONENT})(?:\s*/\s*(${NUM})(%)?)?\s*\)$`, "i");
const OKLAB = new RegExp(String.raw`^oklab\(\s*(${OK_COMPONENT})\s+(${OK_COMPONENT})\s+(${OK_COMPONENT})(?:\s*/\s*(${NUM})(%)?)?\s*\)$`, "i");
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A component as a number; `none` is 0, a percentage is scaled to `percentOf` (1 = 100 %). */
function okNumber(text: string, percentOf: number): number {
	if (text.toLowerCase() === "none") return 0;
	const value = parseFloat(text);
	return text.endsWith("%") ? (value / 100) * percentOf : value;
}

/** Oklab (L, a, b) as 0–255 sRGB channels. Plain clipping, not CSS gamut mapping: enough for a contrast check. */
function oklabToRgb(L: number, a: number, b: number, alpha: number): Rgba {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const linear = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
	const [r, g, bl] = linear.map((x) => {
		const encoded = x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
		return Math.min(255, Math.max(0, encoded * 255));
	}) as [number, number, number];
	return { r, g, b: bl, a: alpha };
}

/** `rgb()`, `rgba()`, `color(srgb …)` (channels 0–1), `oklch()`, `oklab()` (Obsidian 1.15 callouts), `#rgb`, `#rrggbb` or `transparent` as 0–255 channels and alpha 0–1; null for anything else. */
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
	const ok = OKLCH.exec(text) ?? OKLAB.exec(text);
	if (ok !== null) {
		const alpha = ok[4] === undefined ? 1 : Number(ok[4]) / (ok[5] === "%" ? 100 : 1);
		const L = okNumber(ok[1] as string, 1);
		const x = okNumber(ok[2] as string, 0.4);
		if (text.toLowerCase().startsWith("oklab")) return oklabToRgb(L, x, okNumber(ok[3] as string, 0.4), alpha);
		const y = okNumber(ok[3] as string, 360);
		const hue = (y * Math.PI) / 180;
		return oklabToRgb(L, x * Math.cos(hue), x * Math.sin(hue), alpha);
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

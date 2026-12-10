/**
 * The contrast helper of the live word type contrast check (spec 006 T5.2;
 * SDD Quality Requirements, ADR-3): colours as getComputedStyle reports
 * them, the effective background behind semi-transparent layers (a callout
 * tints the note), the WCAG contrast ratio, and the srgb mix the theme
 * fallback produces.
 */

import { describe, expect, it } from "vitest";
import { MIN_TEXT_CONTRAST, blend, colourDistance, contrastRatio, effectiveBackground, hexOf, mixSrgb, parseCssColour } from "../live/contrast";

const WHITE = { r: 255, g: 255, b: 255, a: 1 };
const BLACK = { r: 0, g: 0, b: 0, a: 1 };

describe("parseCssColour", () => {
	it("reads rgb(), rgba(), color(srgb …) with and without alpha, hex and transparent", () => {
		expect(parseCssColour("rgb(8, 109, 221)")).toEqual({ r: 8, g: 109, b: 221, a: 1 });
		expect(parseCssColour("rgba(8, 109, 221, 0.1)")).toEqual({ r: 8, g: 109, b: 221, a: 0.1 });
		expect(parseCssColour("color(srgb 0.5 0.25 1)")).toEqual({ r: 127.5, g: 63.75, b: 255, a: 1 });
		expect(parseCssColour("color(srgb 0 0 1 / 0.5)")).toEqual({ r: 0, g: 0, b: 255, a: 0.5 });
		expect(parseCssColour("color(srgb 0 0 1 / 50%)")).toEqual({ r: 0, g: 0, b: 255, a: 0.5 });
		expect(parseCssColour("#336699")).toEqual({ r: 51, g: 102, b: 153, a: 1 });
		expect(parseCssColour(" #fFf ")).toEqual(WHITE);
		expect(parseCssColour("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
	});

	it("returns null for anything else", () => {
		for (const css of ["", "blue", "var(--link-color)", "color(display-p3 1 0 0)", "#12345", "hsl(0 0% 0%)"]) expect(parseCssColour(css), css).toBeNull();
	});
});

describe("blend and effectiveBackground", () => {
	it("composites a translucent colour over an opaque one", () => {
		expect(blend({ r: 0, g: 0, b: 255, a: 0.1 }, WHITE)).toEqual({ r: 229.5, g: 229.5, b: 255, a: 1 });
		expect(blend(BLACK, WHITE)).toEqual(BLACK);
		expect(blend({ r: 9, g: 9, b: 9, a: 0 }, WHITE)).toEqual(WHITE);
	});

	it("stops at the first opaque layer and tints it with the translucent layers above (innermost first)", () => {
		const callout = ["rgba(0, 0, 0, 0)", "rgba(0, 0, 255, 0.1)", "rgb(255, 255, 255)", "rgb(0, 0, 0)"];
		expect(effectiveBackground(callout)).toEqual({ r: 229.5, g: 229.5, b: 255, a: 1 });
		expect(effectiveBackground(["rgba(0, 0, 0, 0)", "rgb(30, 30, 30)"])).toEqual({ r: 30, g: 30, b: 30, a: 1 });
	});

	it("fails on an unreadable layer and when nothing is opaque", () => {
		expect(() => effectiveBackground(["rgba(0, 0, 0, 0)", "lab(50 0 0)", "rgb(0, 0, 0)"])).toThrow(/Unreadable background colour "lab\(50 0 0\)" \(layer 1\)/);
		expect(() => effectiveBackground(["rgba(0, 0, 0, 0)", "rgba(0, 0, 255, 0.1)"])).toThrow(/No opaque background/);
		expect(() => effectiveBackground([])).toThrow(/No opaque background/);
	});
});

describe("contrastRatio", () => {
	it("is 21 for black on white, 1 for a colour on itself, and the same either way round", () => {
		expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 5);
		expect(contrastRatio(WHITE, BLACK)).toBeCloseTo(21, 5);
		expect(contrastRatio({ r: 8, g: 109, b: 221, a: 1 }, { r: 8, g: 109, b: 221, a: 1 })).toBe(1);
	});

	it("matches WCAG reference pairs around the 4.5:1 threshold", () => {
		const grey = (v: number) => ({ r: v, g: v, b: v, a: 1 });
		expect(contrastRatio(grey(0x76), WHITE)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
		expect(contrastRatio(grey(0x77), WHITE)).toBeLessThan(MIN_TEXT_CONTRAST);
		expect(contrastRatio(grey(0x77), WHITE)).toBeCloseTo(4.48, 2);
	});

	it("composites a translucent text colour over the background first", () => {
		expect(contrastRatio({ r: 0, g: 0, b: 0, a: 0 }, WHITE)).toBe(1);
		expect(contrastRatio({ r: 0, g: 0, b: 0, a: 0.5 }, WHITE)).toBeCloseTo(contrastRatio({ r: 127.5, g: 127.5, b: 127.5, a: 1 }, WHITE), 10);
	});

	it("refuses a translucent background (resolve it with effectiveBackground first)", () => {
		expect(() => contrastRatio(BLACK, { r: 255, g: 255, b: 255, a: 0.5 })).toThrow(/opaque background/);
	});
});

describe("mixSrgb, colourDistance and hexOf", () => {
	it("mixes like color-mix(in srgb, a p%, b)", () => {
		expect(mixSrgb({ r: 255, g: 0, b: 0, a: 1 }, { r: 0, g: 0, b: 255, a: 1 }, 0.6)).toEqual({ r: 153, g: 0, b: 102, a: 1 });
		expect(mixSrgb(WHITE, BLACK, 1)).toEqual(WHITE);
		expect(() => mixSrgb(WHITE, BLACK, 1.5)).toThrow(/weight/);
	});

	it("measures the largest channel difference and prints #rrggbb", () => {
		expect(colourDistance({ r: 10, g: 20, b: 30, a: 1 }, { r: 11, g: 18, b: 30, a: 1 })).toBe(2);
		expect(hexOf({ r: 153, g: 0, b: 101.6, a: 1 })).toBe("#990066");
		expect(hexOf({ r: 300, g: -4, b: 15, a: 1 })).toBe("#ff000f");
	});
});

describe("parseCssColour oklch() and oklab()", () => {
	const near = (css: string, [r, g, b]: [number, number, number], a: number): void => {
		const c = parseCssColour(css);
		expect(c, css).not.toBeNull();
		for (const [got, want] of [[c?.r, r], [c?.g, g], [c?.b, b]] as const) expect(Math.abs((got ?? NaN) - want), css).toBeLessThanOrEqual(1);
		expect(c?.a).toBeCloseTo(a, 10);
	};

	it("reads the 1.15 callout backgrounds", () => {
		near("oklch(0.550587 0.189745 256.787 / 0.1)", [8, 109, 221], 0.1);
		near("oklch(0.602893 0.217554 257.503 / 0.1)", [2, 122, 255], 0.1);
	});

	it("reads a percentage lightness, an opaque colour, a deg hue and a percentage alpha", () => {
		near("oklch(55.0587% 0.189745 256.787deg)", [8, 109, 221], 1);
		near("oklch(0.550587 0.189745 256.787 / 10%)", [8, 109, 221], 0.1);
	});

	it("treats a none hue as 0", () => {
		near("oklch(1 0 none)", [255, 255, 255], 1);
		near("oklch(0 none none)", [0, 0, 0], 1);
	});

	it("clips an out-of-gamut colour to 0–255", () => {
		const c = parseCssColour("oklch(0.7 0.4 150)");
		expect(c).not.toBeNull();
		for (const v of [c?.r, c?.g, c?.b]) {
			expect(v).toBeGreaterThanOrEqual(0);
			expect(v).toBeLessThanOrEqual(255);
		}
		expect(c?.r).toBe(0);
	});

	it("reads oklab() like the equivalent oklch()", () => {
		const h = (256.787 * Math.PI) / 180;
		const a = 0.189745 * Math.cos(h);
		const b = 0.189745 * Math.sin(h);
		near(`oklab(0.550587 ${a} ${b} / 0.1)`, [8, 109, 221], 0.1);
	});

	it("rejects malformed values", () => {
		for (const css of ["oklch(0.5 0.1)", "oklch(a b c)", "oklch(0.5 0.1 20 30)"]) expect(parseCssColour(css), css).toBeNull();
	});

	it("resolves a translucent oklch layer over an opaque one", () => {
		const bg = effectiveBackground(["oklch(0.550587 0.189745 256.787 / 0.1)", "rgb(255, 255, 255)"]);
		expect(bg.a).toBe(1);
		expect(Math.abs(bg.r - (255 * 0.9 + 8 * 0.1))).toBeLessThanOrEqual(0.2);
		expect(Math.abs(bg.g - (255 * 0.9 + 109 * 0.1))).toBeLessThanOrEqual(0.2);
		expect(Math.abs(bg.b - (255 * 0.9 + 221 * 0.1))).toBeLessThanOrEqual(0.2);
	});
});

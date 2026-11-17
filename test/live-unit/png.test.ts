/**
 * The screenshot run's PNG check (plan T7.3): decode the captured image and
 * tell from its mean brightness whether it shows the theme it is named after.
 */

import { describe, expect, it } from "vitest";
import { IMAGE_THEME, decodePng, imageThemeMismatch, meanBrightness, type DecodedPng } from "../live/png";
import { encodePng, gradient, rawPng, solid, type Pixel } from "./pngFixture";

const pixelAt = (img: DecodedPng, x: number, y: number): number[] => [...img.pixels.subarray((y * img.width + x) * img.channels, (y * img.width + x + 1) * img.channels)];

describe("decodePng", () => {
	it("decodes RGB rows under every filter type (None, Sub, Up, Average, Paeth)", () => {
		const rows = gradient(7, 10);
		const img = decodePng(encodePng(rows, { filters: [0, 1, 2, 3, 4] }));
		expect([img.width, img.height, img.channels]).toEqual([7, 10, 3]);
		for (let y = 0; y < 10; y++) for (let x = 0; x < 7; x++) expect(pixelAt(img, x, y), `${x},${y}`).toEqual(rows[y]?.[x]?.slice(0, 3));
	});

	it("decodes RGBA, as Page.captureScreenshot may give it", () => {
		const rows = gradient(5, 6);
		const img = decodePng(encodePng(rows, { alpha: true, filters: [4, 3, 2, 1] }));
		expect(img.channels).toBe(4);
		expect(pixelAt(img, 4, 5)).toEqual(rows[5]?.[4]);
	});

	it("rejects an unknown row filter", () => {
		const raw = Buffer.concat([Buffer.from([7, 1, 2, 3]), Buffer.from([0, 4, 5, 6])]);
		expect(() => decodePng(rawPng(1, 2, raw))).toThrow(/Bad PNG filter 7 in row 0/);
	});

	it("rejects image data shorter than the header promises", () => {
		const raw = Buffer.from([0, 1, 2, 3, 0, 4]);
		expect(() => decodePng(rawPng(1, 2, raw))).toThrow(/Truncated PNG data: 6 of 8 bytes/);
	});

	it("rejects data that is not a PNG", () => {
		expect(() => decodePng(Buffer.from("not a png at all"))).toThrow(/Not a PNG/);
	});

	it("rejects formats a screenshot never has (palette, 16 bit, interlaced)", () => {
		const png = encodePng(solid(2, 2, 0));
		const palette = Buffer.from(png);
		palette[8 + 8 + 9] = 3;
		expect(() => decodePng(palette)).toThrow(/Unsupported PNG/);
		const deep = Buffer.from(png);
		deep[8 + 8 + 8] = 16;
		expect(() => decodePng(deep)).toThrow(/Unsupported PNG/);
		const interlaced = Buffer.from(png);
		interlaced[8 + 8 + 12] = 1;
		expect(() => decodePng(interlaced)).toThrow(/Unsupported PNG/);
	});
});

describe("meanBrightness", () => {
	it("is 0 for black, 255 for white and in between for grey", () => {
		expect(meanBrightness(decodePng(encodePng(solid(40, 30, 0))))).toBe(0);
		expect(meanBrightness(decodePng(encodePng(solid(40, 30, 255))))).toBe(255);
		expect(meanBrightness(decodePng(encodePng(solid(40, 30, 128))))).toBeCloseTo(128);
	});

	it("samples a grid, so a stripe in one column cannot dominate (no aliasing of the step with the width)", () => {
		// 50 × 200 with 200 samples: a flat step of 50 would hit column 0 only.
		const rows = Array.from({ length: 200 }, () => Array.from({ length: 50 }, (_, x): Pixel => (x === 0 ? [0, 0, 0] : [255, 255, 255])));
		expect(meanBrightness(decodePng(encodePng(rows)), 200)).toBeGreaterThan(220);
	});

	it("samples alternating columns evenly", () => {
		const rows = Array.from({ length: 200 }, () => Array.from({ length: 50 }, (_, x): Pixel => (x % 2 === 0 ? [255, 255, 255] : [0, 0, 0])));
		const mean = meanBrightness(decodePng(encodePng(rows)), 200);
		expect(mean).toBeGreaterThan(90);
		expect(mean).toBeLessThan(165);
	});

	it("averages a half-dark, half-light image to about the middle", () => {
		const rows = Array.from({ length: 50 }, (_, y) => Array.from({ length: 50 }, (): Pixel => (y < 25 ? [0, 0, 0] : [255, 255, 255])));
		expect(meanBrightness(decodePng(encodePng(rows)))).toBeGreaterThan(100);
		expect(meanBrightness(decodePng(encodePng(rows)))).toBeLessThan(155);
	});
});

describe("imageThemeMismatch", () => {
	it("accepts a dark image for dark and a light one for light", () => {
		expect(imageThemeMismatch(40, "dark")).toBeNull();
		expect(imageThemeMismatch(245, "light")).toBeNull();
	});

	it("names a fully light image under the dark name (the leaked frames measured 240-255)", () => {
		expect(imageThemeMismatch(248, "dark")).toMatch(/mean brightness 248 .*want < 110/);
		expect(imageThemeMismatch(IMAGE_THEME.darkBelow, "dark")).not.toBeNull();
	});

	it("names a dark image under the light name", () => {
		expect(imageThemeMismatch(30, "light")).toMatch(/want > 140/);
	});
});

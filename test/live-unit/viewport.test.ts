/**
 * Viewport fitting of the screenshot run (plan T7.3): the window grows so
 * the content of a state (form, note, settings list, panel, dialog) shows
 * in full, up to Chromium's capture limit; what still does not fit is
 * captured in tiles by scrolling.
 */

import { describe, expect, it } from "vitest";
import { CONTENT_MARGIN_PX, MAX_CAPTURE_DEVICE_PX, fitViewportHeight, overflowOf, pickTileScroller, tileOffsets, viewportCap } from "../live/viewport";

const desktop = { base: 800, cap: 16_000 };

describe("viewportCap", () => {
	it("is Chromium's capture limit in device pixels over the device pixel ratio", () => {
		expect(viewportCap({ deviceScaleFactor: 1 })).toBe(MAX_CAPTURE_DEVICE_PX);
		expect(viewportCap({ deviceScaleFactor: 2 })).toBe(MAX_CAPTURE_DEVICE_PX / 2);
		expect(viewportCap({ deviceScaleFactor: 3 })).toBe(Math.floor(MAX_CAPTURE_DEVICE_PX / 3));
	});

	it("treats a missing or odd ratio as 1", () => {
		expect(viewportCap({ deviceScaleFactor: 0 })).toBe(MAX_CAPTURE_DEVICE_PX);
		expect(viewportCap({ deviceScaleFactor: Number.NaN })).toBe(MAX_CAPTURE_DEVICE_PX);
	});
});

describe("overflowOf", () => {
	it("is how far the content (plus a margin) runs past the scroller's box", () => {
		expect(overflowOf({ content: 1300, client: 760 })).toBe(1300 + CONTENT_MARGIN_PX - 760);
	});

	it("is 0 when the content fits, however much scroll-past-end padding follows it", () => {
		expect(overflowOf({ content: 400, client: 760 })).toBe(0);
		expect(overflowOf({ content: 760 - CONTENT_MARGIN_PX, client: 760 })).toBe(0);
	});

	it("rounds up and ignores unreadable values", () => {
		expect(overflowOf({ content: 800.2, client: 800 }, 0)).toBe(1);
		expect(overflowOf({ content: Number.NaN, client: 800 })).toBe(0);
	});
});

describe("fitViewportHeight", () => {
	it("keeps the base height when nothing overflows", () => {
		expect(fitViewportHeight(800, [], desktop)).toEqual({ height: 800, capped: false });
		expect(fitViewportHeight(800, [0, 1], desktop)).toEqual({ height: 800, capped: false });
	});

	it("grows by the largest overflow, so the longest content shows in full", () => {
		expect(fitViewportHeight(800, [120, 460, 30], desktop)).toEqual({ height: 1260, capped: false });
	});

	it("grows from the current height on the second measurement, and stops when the content fits", () => {
		expect(fitViewportHeight(1260, [40], desktop)).toEqual({ height: 1300, capped: false });
		expect(fitViewportHeight(1260, [0], desktop)).toEqual({ height: 1260, capped: false });
	});

	it("never shrinks below the base", () => {
		expect(fitViewportHeight(600, [], desktop)).toEqual({ height: 800, capped: false });
	});

	it("caps at the device limit and says so", () => {
		expect(fitViewportHeight(800, [500_000], desktop)).toEqual({ height: 16_000, capped: true });
		expect(fitViewportHeight(844, [9_000], { base: 844, cap: 8_000 })).toEqual({ height: 8_000, capped: true });
	});

	it("ignores negative and non-finite measurements and rounds up fractions", () => {
		expect(fitViewportHeight(800, [-50, Number.NaN, Number.POSITIVE_INFINITY], desktop)).toEqual({ height: 800, capped: false });
		expect(fitViewportHeight(800, [10.2], desktop).height).toBe(811);
	});
});

describe("tileOffsets", () => {
	it("is one tile at the top when the content fits", () => {
		expect(tileOffsets({ content: 700, client: 800 })).toEqual([0]);
	});

	it("steps by the visible height and ends with a full last tile at the content's end", () => {
		const client = 16_000;
		const content = 40_000 - CONTENT_MARGIN_PX;
		expect(tileOffsets({ content, client })).toEqual([0, 16_000, 24_000]);
	});

	it("needs no extra tile when the content ends exactly at a tile boundary", () => {
		expect(tileOffsets({ content: 1600 - CONTENT_MARGIN_PX, client: 800 })).toEqual([0, 800]);
	});

	it("covers every pixel of the content: consecutive tiles touch or overlap", () => {
		for (const content of [801, 1234, 5000, 16_001, 31_999]) {
			const offsets = tileOffsets({ content, client: 800 });
			for (let i = 1; i < offsets.length; i++) expect((offsets[i] ?? 0) - (offsets[i - 1] ?? 0)).toBeLessThanOrEqual(800);
			expect((offsets.at(-1) ?? 0) + 800).toBeGreaterThanOrEqual(content + CONTENT_MARGIN_PX);
		}
	});

	it("does not tile an empty box", () => {
		expect(tileOffsets({ content: 5000, client: 0 })).toEqual([0]);
	});
});

describe("pickTileScroller", () => {
	it("picks the scrollable scroller with the most content left over", () => {
		const scrollers = [
			{ index: 0, content: 30_000, client: 16_000, scrollable: false },
			{ index: 1, content: 30_000, client: 15_900, scrollable: true },
			{ index: 2, content: 17_000, client: 16_000, scrollable: true },
		];
		expect(pickTileScroller(scrollers)?.index).toBe(1);
	});

	it("is null when everything fits", () => {
		expect(pickTileScroller([{ index: 0, content: 500, client: 800, scrollable: true }])).toBeNull();
	});

	it("reports overflowing content that no scroller can scroll", () => {
		expect(() => pickTileScroller([{ index: 0, content: 30_000, client: 16_000, scrollable: false }])).toThrow(/overflows by .* px, but no scroller there can scroll/);
	});
});

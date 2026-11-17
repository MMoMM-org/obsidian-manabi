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

	it("adds no margin to content that fills its box exactly (it would grow the viewport on every pass)", () => {
		expect(overflowOf({ content: 760, client: 760 })).toBe(0);
		expect(overflowOf({ content: 761, client: 760 })).toBe(0);
		expect(overflowOf({ content: 762, client: 760 })).toBe(2 + CONTENT_MARGIN_PX);
	});

	it("rounds up and ignores unreadable values", () => {
		expect(overflowOf({ content: 801.2, client: 800 }, 0)).toBe(2);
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
	const sc = (index: number, content: number, client: number, scrollable: boolean, parent: number | null = null) => ({ index, content, client, scrollable, parent });

	it("picks the scrollable scroller with the most content left over", () => {
		const scrollers = [sc(0, 30_000, 16_000, false), sc(1, 30_000, 15_900, true, 0), sc(2, 17_000, 16_000, true)];
		expect(pickTileScroller(scrollers)?.scroller.index).toBe(1);
	});

	it("is null when everything fits", () => {
		expect(pickTileScroller([sc(0, 500, 800, true)])).toBeNull();
	});

	it("does not call content cut off for the margin alone: a fixed box whose content ends just inside it fits", () => {
		expect(pickTileScroller([sc(0, 792, 800, false)])).toBeNull();
		expect(pickTileScroller([sc(0, 801, 800, false)])).toBeNull(); // within the rounding slack
	});

	it("reports overflowing content that no scroller can scroll, naming the element", () => {
		expect(() => pickTileScroller([{ ...sc(0, 30_000, 16_000, false), el: "div.modal" }])).toThrow(/^div\.modal overflows by 14000 px, but no scroller there can scroll/);
		expect(() => pickTileScroller([sc(0, 30_000, 16_000, false)])).toThrow(/^The content overflows by 14000 px/);
	});

	it("does not call content cut off in a box that does not clip it (overflow visible): it shows past the box", () => {
		expect(pickTileScroller([{ ...sc(0, 1623, 1200, false), clips: false }])).toBeNull();
		expect(() => pickTileScroller([{ ...sc(0, 1623, 1200, false), clips: true }])).toThrow(/overflows by 423 px/);
	});

	it("lists other cut-off scrollers, but not the picked one's ancestors or descendants", () => {
		const scrollers = [sc(0, 30_000, 16_000, false), sc(1, 30_000, 16_000, true, 0), sc(2, 20_000, 16_000, false, 1), sc(3, 17_000, 16_000, true), sc(4, 100, 800, true)];
		const plan = pickTileScroller(scrollers);
		expect(plan?.scroller.index).toBe(1);
		expect(plan?.others.map((o) => o.index)).toEqual([3]);
	});
});

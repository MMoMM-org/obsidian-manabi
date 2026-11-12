/**
 * Viewport fitting of the screenshot run (plan T7.3): the window grows so
 * the scrolled parts of a state (form, note, settings list, panel, dialog)
 * show in full, up to a cap per device.
 */

import { describe, expect, it } from "vitest";
import { VIEWPORT_CAP, fitViewportHeight } from "../live/viewport";

const desktop = { base: 800, cap: VIEWPORT_CAP.desktop };

describe("fitViewportHeight", () => {
	it("keeps the base height when nothing scrolls", () => {
		expect(fitViewportHeight(800, [], desktop)).toEqual({ height: 800, capped: false });
		expect(fitViewportHeight(800, [0, 1], desktop)).toEqual({ height: 800, capped: false });
	});

	it("grows by the largest overflow, so the longest scroller shows in full", () => {
		expect(fitViewportHeight(800, [120, 460, 30], desktop)).toEqual({ height: 1260, capped: false });
	});

	it("grows from the current height on the second measurement (layout changed after the first resize)", () => {
		expect(fitViewportHeight(1260, [40], desktop)).toEqual({ height: 1300, capped: false });
		expect(fitViewportHeight(1260, [0], desktop)).toEqual({ height: 1260, capped: false });
	});

	it("never shrinks below the base, even from a grown viewport", () => {
		expect(fitViewportHeight(600, [], desktop)).toEqual({ height: 800, capped: false });
	});

	it("caps a very long note and says so", () => {
		expect(fitViewportHeight(800, [500_000], desktop)).toEqual({ height: VIEWPORT_CAP.desktop, capped: true });
		expect(fitViewportHeight(844, [5_000], { base: 844, cap: VIEWPORT_CAP.mobile })).toEqual({ height: VIEWPORT_CAP.mobile, capped: true });
	});

	it("ignores negative and non-finite measurements", () => {
		expect(fitViewportHeight(800, [-50, Number.NaN, Number.POSITIVE_INFINITY], desktop)).toEqual({ height: 800, capped: false });
	});

	it("rounds up fractional overflows", () => {
		expect(fitViewportHeight(800, [10.2], desktop).height).toBe(811);
	});
});

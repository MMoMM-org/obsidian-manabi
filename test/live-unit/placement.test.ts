/**
 * Where the target strip sits relative to the word it belongs to
 * (spec 005 T5.1, #46): the pure check behind the live placement tests.
 */

import { describe, expect, it } from "vitest";
import { stripPlacement } from "../live/placement";

const VIEWPORT = { width: 1200, height: 800 };
const line = (x: number, y: number, width = 40, height = 20) => ({ x, y, width, height });

describe("stripPlacement", () => {
	it("attaches a strip just above a one-line word to that line", () => {
		const word = line(100, 300);
		expect(stripPlacement({ x: 94, y: 246, width: 200, height: 50 }, [word], VIEWPORT)).toEqual({ side: "above", line: "first", gap: 4, inViewport: true });
	});

	it("attaches a strip just below a one-line word to that line", () => {
		expect(stripPlacement({ x: 94, y: 324, width: 200, height: 50 }, [line(100, 300)], VIEWPORT)).toEqual({ side: "below", line: "last", gap: 4, inViewport: true });
	});

	it("uses the first line box above a wrapped word and the last one below it, whatever order the boxes come in", () => {
		const first = line(700, 300, 20);
		const last = line(10, 330, 20);
		expect(stripPlacement({ x: 4, y: 246, width: 200, height: 50 }, [last, first], VIEWPORT)).toMatchObject({ side: "above", line: "first", gap: 4 });
		expect(stripPlacement({ x: 4, y: 354, width: 200, height: 50 }, [first, last], VIEWPORT)).toMatchObject({ side: "below", line: "last", gap: 4 });
	});

	it("reports a strip far from the word as detached, with the smaller of the two gaps", () => {
		expect(stripPlacement({ x: 0, y: 100, width: 200, height: 50 }, [line(100, 300)], VIEWPORT)).toEqual({ side: "detached", line: null, gap: 150, inViewport: true });
	});

	it("does not count a strip overlapping the word as attached", () => {
		expect(stripPlacement({ x: 94, y: 290, width: 200, height: 50 }, [line(100, 300)], VIEWPORT).side).toBe("detached");
	});

	it("tolerates sub-pixel rounding at the edges and the gap", () => {
		expect(stripPlacement({ x: -0.4, y: 246.6, width: 200, height: 50 }, [line(100, 300)], VIEWPORT)).toMatchObject({ side: "above", inViewport: true });
	});

	it("reports a strip that leaves the window on any side", () => {
		const word = [line(100, 300)];
		const outside = [
			{ x: -10, y: 246, width: 200, height: 50 },
			{ x: 1100, y: 246, width: 200, height: 50 },
			{ x: 94, y: -30, width: 200, height: 50 },
			{ x: 94, y: 780, width: 200, height: 50 },
		];
		for (const strip of outside) expect(stripPlacement(strip, word, VIEWPORT).inViewport, JSON.stringify(strip)).toBe(false);
	});

	it("honours a custom gap limit", () => {
		const strip = { x: 94, y: 243, width: 200, height: 50 };
		expect(stripPlacement(strip, [line(100, 300)], VIEWPORT).side).toBe("above");
		expect(stripPlacement(strip, [line(100, 300)], VIEWPORT, 5).side).toBe("detached");
	});

	it("rejects a word without line boxes", () => {
		expect(() => stripPlacement({ x: 0, y: 0, width: 10, height: 10 }, [], VIEWPORT)).toThrow(/no line boxes/);
	});
});

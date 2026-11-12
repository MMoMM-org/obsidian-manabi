/**
 * Theme checks of the screenshot run (plan T7.3): a capture is taken only
 * once the window shows the theme it is named after, by body class and by
 * the luminance of its background, stable over two probes.
 */

import { describe, expect, it } from "vitest";
import { THEME_WAIT, luminance, nextThemeStep, parseRgb, themeMismatch, type ThemeProbe, type ThemeWait } from "../live/theme";

const DARK: ThemeProbe = { dark: true, light: false, background: "rgb(30, 30, 30)" };
const LIGHT: ThemeProbe = { dark: false, light: true, background: "rgb(255, 255, 255)" };

describe("parseRgb / luminance", () => {
	it("reads rgb() and rgba() as computed styles give them", () => {
		expect(parseRgb("rgb(30, 30, 30)")).toEqual({ r: 30, g: 30, b: 30, a: 1 });
		expect(parseRgb("rgba(255, 0, 10, 0.5)")).toEqual({ r: 255, g: 0, b: 10, a: 0.5 });
		expect(parseRgb("rgba(0, 0, 0, 0)")?.a).toBe(0);
	});

	it("does not read other colour forms", () => {
		expect(parseRgb("transparent")).toBeNull();
		expect(parseRgb("")).toBeNull();
		expect(parseRgb("#fff")).toBeNull();
	});

	it("gives black 0, white 1 and Obsidian's dark background well under one half", () => {
		expect(luminance({ r: 0, g: 0, b: 0 })).toBe(0);
		expect(luminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1);
		expect(luminance({ r: 30, g: 30, b: 30 })).toBeLessThan(0.05);
	});
});

describe("themeMismatch", () => {
	it("accepts the expected class with a matching background", () => {
		expect(themeMismatch(DARK, "dark")).toBeNull();
		expect(themeMismatch(LIGHT, "light")).toBeNull();
	});

	it("names a wrong or doubled body class", () => {
		expect(themeMismatch(LIGHT, "dark")).toMatch(/body class/);
		expect(themeMismatch({ ...DARK, light: true }, "dark")).toMatch(/body class/);
	});

	it("names a background that is light under the dark class (the CSS of the other theme landed late)", () => {
		expect(themeMismatch({ ...DARK, background: "rgb(250, 250, 250)" }, "dark")).toMatch(/background rgb\(250, 250, 250\) is light/);
		expect(themeMismatch({ ...LIGHT, background: "rgb(20, 20, 20)" }, "light")).toMatch(/is dark/);
	});

	it("relies on the class alone when no background colour is readable", () => {
		expect(themeMismatch({ ...DARK, background: "rgba(0, 0, 0, 0)" }, "dark")).toBeNull();
		expect(themeMismatch({ ...DARK, background: "" }, "dark")).toBeNull();
	});
});

describe("nextThemeStep", () => {
	const start: ThemeWait = { streak: 0, matchedOnce: false, reapplied: false };

	it("is done after two matching probes in a row", () => {
		const one = nextThemeStep(start, true, 100);
		expect(one.action).toBe("wait");
		expect(nextThemeStep(one.state, true, 250).action).toBe("done");
	});

	it("re-applies once when the theme flips back after matching", () => {
		const matched = nextThemeStep(start, true, 100).state;
		const flipped = nextThemeStep(matched, false, 250);
		expect(flipped).toEqual({ action: "reapply", state: { streak: 0, matchedOnce: true, reapplied: true } });
		expect(nextThemeStep(flipped.state, false, 400).action).toBe("wait");
	});

	it("re-applies once when it never matched by half the budget", () => {
		expect(nextThemeStep(start, false, 100).action).toBe("wait");
		expect(nextThemeStep(start, false, THEME_WAIT.timeoutMs / 2).action).toBe("reapply");
	});

	it("gives up when the budget is spent", () => {
		expect(nextThemeStep({ ...start, reapplied: true }, false, THEME_WAIT.timeoutMs).action).toBe("fail");
		expect(nextThemeStep({ streak: 1, matchedOnce: true, reapplied: true }, true, THEME_WAIT.timeoutMs).action).toBe("done");
	});
});

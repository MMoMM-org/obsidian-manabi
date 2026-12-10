// @vitest-environment node
/**
 * Computed CSS colours as `#rrggbb` for the colour picker (spec 006, SDD Implementation Gotchas
 * "Colour control"): Chromium serialises `color-mix()` results as `color(srgb …)`, plain colours as `rgb()`.
 */

import { describe, expect, it } from "vitest";
import { cssColourToHex } from "../../../src/ui/settings/cssColour";

describe("cssColourToHex", () => {
	it.each([
		["rgb(37, 99, 235)", "#2563eb"],
		["rgba(8, 145, 178, 0.5)", "#0891b2"],
		["rgb(0 0 0)", "#000000"],
		["rgb(255 255 255 / 0.4)", "#ffffff"],
		["color(srgb 0.5 0.25 1)", "#8040ff"],
		["color(srgb 0.145098 0.388235 0.921569 / 0.8)", "#2563eb"],
		["  rgb(1.6, 2.4, 300)  ", "#0202ff"],
	])("converts %s to %s", (input, hex) => {
		expect(cssColourToHex(input)).toBe(hex);
	});

	it.each(["", "red", "var(--color-blue)", "color(display-p3 1 0 0)", "rgb(1, 2)", "hsl(0 100% 50%)", "rgb(1.2.3, 4, 5)", "color(srgb 0.5 1..2 0)", "rgb(50%, 20%, 10%)"])("returns null for %j", (input) => {
		expect(cssColourToHex(input)).toBeNull();
	});
});

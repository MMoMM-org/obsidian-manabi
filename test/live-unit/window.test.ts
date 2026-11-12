/**
 * Sizing Obsidian's window after launch (plan T7.3): the ways are tried in
 * order until the page reports the wanted size.
 */

import { describe, expect, it } from "vitest";
import { firstWorkingResize, innerMatches } from "../live/window";

const want = { width: 1920, height: 1200 };

describe("innerMatches", () => {
	it("accepts the exact size and a height short by a title bar at most", () => {
		expect(innerMatches({ width: 1920, height: 1200 }, want)).toBe(true);
		expect(innerMatches({ width: 1920, height: 1172 }, want)).toBe(true);
	});

	it("rejects another width or a much smaller height (clamped to the screen)", () => {
		expect(innerMatches({ width: 1280, height: 1200 }, want)).toBe(false);
		expect(innerMatches({ width: 1920, height: 1000 }, want)).toBe(false);
	});
});

describe("firstWorkingResize", () => {
	it("stops at the first way after which the size matches", async () => {
		const ran: string[] = [];
		let inner = { width: 1280, height: 800 };
		const result = await firstWorkingResize(
			[
				{ name: "cdp", run: () => Promise.resolve(void ran.push("cdp")) },
				{ name: "electron", run: () => Promise.resolve(void (ran.push("electron"), (inner = { ...want }))) },
				{ name: "resizeTo", run: () => Promise.resolve(void ran.push("resizeTo")) },
			],
			() => Promise.resolve(inner),
			want,
		);
		expect(result).toEqual({ via: "electron", inner: want, tried: ["cdp: size stayed 1280x800"] });
		expect(ran).toEqual(["cdp", "electron"]);
	});

	it("goes on past a way that throws and reports every attempt when none works", async () => {
		const result = await firstWorkingResize(
			[
				{ name: "cdp", run: () => Promise.reject(new Error("Browser.setWindowBounds not supported")) },
				{ name: "resizeTo", run: () => Promise.resolve() },
			],
			() => Promise.resolve({ width: 1280, height: 800 }),
			want,
		);
		expect(result).toEqual({ via: null, inner: { width: 1280, height: 800 }, tried: ["cdp: Browser.setWindowBounds not supported", "resizeTo: size stayed 1280x800"] });
	});

	it("does nothing when the window already has the size", async () => {
		const result = await firstWorkingResize([{ name: "cdp", run: () => Promise.reject(new Error("must not run")) }], () => Promise.resolve(want), want);
		expect(result).toEqual({ via: "already", inner: want, tried: [] });
	});
});

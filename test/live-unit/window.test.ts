/**
 * Sizing Obsidian's window after launch (plan T7.3): the ways are tried in
 * order until the page reports the wanted size, placed at the top left of
 * the screen's work area.
 */

import { describe, expect, it } from "vitest";
import { firstWorkingResize, innerMatches, placeWindow } from "../live/window";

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

	it("stops after a failed placement when the size already matches, without trying to resize a good window", async () => {
		const ran: string[] = [];
		const result = await firstWorkingResize(
			[
				{ name: "electron", run: () => Promise.reject(new Error("no @electron/remote")) },
				{ name: "cdp", run: () => Promise.resolve(void ran.push("cdp")) },
			],
			() => Promise.resolve(want),
			want,
		);
		expect(result).toEqual({ via: "size ok, placement failed (electron: no @electron/remote)", inner: want, tried: [] });
		expect(ran).toEqual([]);
	});

	it("runs the first way even when the size already matches: it also places the window", async () => {
		const ran: string[] = [];
		const result = await firstWorkingResize([{ name: "electron", run: () => Promise.resolve(void ran.push("electron")) }, { name: "cdp", run: () => Promise.resolve(void ran.push("cdp")) }], () => Promise.resolve(want), want);
		expect(result).toEqual({ via: "electron", inner: want, tried: [] });
		expect(ran).toEqual(["electron"]);
	});
});

describe("placeWindow", () => {
	const frame = { width: 0, height: 28 };

	it("puts the window at the work area's top left with the wanted content size plus the frame", () => {
		expect(placeWindow({ want: { width: 1440, height: 900 }, frame, workArea: { x: 0, y: 25, width: 1920, height: 1175 } })).toEqual({ x: 0, y: 25, width: 1440, height: 928 });
	});

	it("never makes the outer window larger than the work area (menu bar, dock)", () => {
		expect(placeWindow({ want, frame, workArea: { x: 0, y: 25, width: 1920, height: 1175 } })).toEqual({ x: 0, y: 25, width: 1920, height: 1175 });
	});

	it("uses the work area of a second screen as it is (its origin may be negative)", () => {
		expect(placeWindow({ want, frame: { width: 0, height: 0 }, workArea: { x: -2560, y: 0, width: 2560, height: 1415 } })).toEqual({ x: -2560, y: 0, width: 1920, height: 1200 });
	});

	it("places at 0,0 unclamped when the screen is unknown", () => {
		expect(placeWindow({ want, frame, workArea: null })).toEqual({ x: 0, y: 0, width: 1920, height: 1228 });
	});

	it("ignores a negative or unreadable frame", () => {
		expect(placeWindow({ want, frame: { width: -4, height: Number.NaN }, workArea: null })).toEqual({ x: 0, y: 0, width: 1920, height: 1200 });
	});
});

/**
 * Live harness configuration from the environment (SDD ADR-14, plan T7.2):
 * which Obsidian binary runs, which version it must report, and when live
 * tests skip.
 */

import { describe, expect, it } from "vitest";
import { DEFAULT_OBSIDIAN_BIN, DEFAULT_WINDOW, parseWindowSize, resolveLiveConfig } from "../live/config";
import { waitFor } from "../live/wait";

const nothingExists = () => false;
const everythingExists = () => true;

describe("resolveLiveConfig", () => {
	it("defaults to the macOS app and the production build", () => {
		const config = resolveLiveConfig({}, everythingExists, "/repo");
		expect(config).toMatchObject({ bin: DEFAULT_OBSIDIAN_BIN, available: true, pluginDir: "/repo/build", expectVersion: null, label: "default", livePerf: false });
		expect(DEFAULT_OBSIDIAN_BIN).toBe("/Applications/Obsidian.app/Contents/MacOS/Obsidian");
	});

	it("is unavailable when the binary does not exist (container, CI)", () => {
		expect(resolveLiveConfig({}, nothingExists, "/repo").available).toBe(false);
	});

	it("takes the binary, expected version and label from the environment", () => {
		const seen: string[] = [];
		const config = resolveLiveConfig(
			{ OBSIDIAN_BIN: "/Apps/Obsidian-1.15.0.app/Contents/MacOS/Obsidian", OBSIDIAN_EXPECT_VERSION: "1.15.0" },
			(p) => (seen.push(p), true),
			"/repo",
		);
		expect(config).toMatchObject({ bin: "/Apps/Obsidian-1.15.0.app/Contents/MacOS/Obsidian", expectVersion: "1.15.0", label: "1.15.0", available: true });
		expect(seen).toEqual(["/Apps/Obsidian-1.15.0.app/Contents/MacOS/Obsidian"]);
		expect(resolveLiveConfig({ OBSIDIAN_VERSION_LABEL: "latest" }, everythingExists, "/repo").label).toBe("latest");
	});

	it("treats empty variables as unset", () => {
		const config = resolveLiveConfig({ OBSIDIAN_BIN: "", OBSIDIAN_EXPECT_VERSION: "" }, everythingExists, "/repo");
		expect(config).toMatchObject({ bin: DEFAULT_OBSIDIAN_BIN, expectVersion: null, asarPath: null });
	});

	it("takes the app asar from OBSIDIAN_ASAR and labels the run with its version", () => {
		const config = resolveLiveConfig({ OBSIDIAN_ASAR: "/cache/obsidian-1.15.0.asar" }, everythingExists, "/repo");
		expect(config).toMatchObject({ asarPath: "/cache/obsidian-1.15.0.asar", label: "asar obsidian-1.15.0.asar" });
		expect(resolveLiveConfig({}, everythingExists, "/repo").asarPath).toBeNull();
	});

	it("can be switched off with MANABI_LIVE=0 and pointed at another plugin build", () => {
		expect(resolveLiveConfig({ MANABI_LIVE: "0" }, everythingExists, "/repo").available).toBe(false);
		expect(resolveLiveConfig({ MANABI_PLUGIN_DIR: "/elsewhere" }, everythingExists, "/repo").pluginDir).toBe("/elsewhere");
	});

	it("enables the live perf smoke only with MANABI_LIVE_PERF=1", () => {
		expect(resolveLiveConfig({ MANABI_LIVE_PERF: "1" }, everythingExists, "/repo").livePerf).toBe(true);
		for (const value of ["", "0", "true", undefined]) {
			expect(resolveLiveConfig({ MANABI_LIVE_PERF: value }, everythingExists, "/repo").livePerf).toBe(false);
		}
	});

	it("runs the dev-build checks only with MANABI_LIVE_DEV=1, on the one-shot dev build by default", () => {
		expect(resolveLiveConfig({ MANABI_LIVE_DEV: "1" }, everythingExists, "/repo")).toMatchObject({ liveDev: true, pluginDir: "/repo/build-dev" });
		expect(resolveLiveConfig({ MANABI_LIVE_DEV: "1", MANABI_PLUGIN_DIR: "/mine" }, everythingExists, "/repo").pluginDir).toBe("/mine");
		for (const value of ["", "0", "true", undefined]) {
			expect(resolveLiveConfig({ MANABI_LIVE_DEV: value }, everythingExists, "/repo")).toMatchObject({ liveDev: false, pluginDir: "/repo/build" });
		}
	});

	it("captures the mockup screenshots only with MANABI_LIVE_SCREENSHOTS=1", () => {
		expect(resolveLiveConfig({ MANABI_LIVE_SCREENSHOTS: "1" }, everythingExists, "/repo").liveScreenshots).toBe(true);
		for (const value of ["", "0", "yes", undefined]) {
			expect(resolveLiveConfig({ MANABI_LIVE_SCREENSHOTS: value }, everythingExists, "/repo").liveScreenshots).toBe(false);
		}
	});
});

describe("waitFor", () => {
	it("resolves the first truthy probe result", async () => {
		let calls = 0;
		await expect(waitFor(async () => (++calls >= 3 ? "ready" : null), { timeoutMs: 1000, intervalMs: 1, what: "x" })).resolves.toBe("ready");
		expect(calls).toBe(3);
	});

	it("times out naming what it waited for", async () => {
		await expect(waitFor(async () => false, { timeoutMs: 20, intervalMs: 5, what: "workspace layout" })).rejects.toThrow(
			/Timed out after 20 ms waiting for workspace layout/,
		);
	});

	it("stops at once when the probe throws", async () => {
		let calls = 0;
		const probe = async () => {
			calls++;
			throw new Error("Obsidian exited with code 1");
		};
		await expect(waitFor(probe, { timeoutMs: 1000, intervalMs: 1, what: "x" })).rejects.toThrow(/exited with code 1/);
		expect(calls).toBe(1);
	});
});

describe("parseWindowSize / MANABI_LIVE_WINDOW", () => {
	it("defaults to 1920 × 1200, the user's main screen", () => {
		expect(DEFAULT_WINDOW).toEqual({ width: 1920, height: 1200 });
		expect(resolveLiveConfig({}, everythingExists, "/repo").window).toEqual(DEFAULT_WINDOW);
		expect(resolveLiveConfig({ MANABI_LIVE_WINDOW: "" }, everythingExists, "/repo").window).toEqual(DEFAULT_WINDOW);
	});

	it("reads WIDTHxHEIGHT, also with × or spaces", () => {
		expect(parseWindowSize("1440x900")).toEqual({ width: 1440, height: 900 });
		expect(parseWindowSize(" 2560 × 1440 ")).toEqual({ width: 2560, height: 1440 });
		expect(parseWindowSize("1280X800")).toEqual({ width: 1280, height: 800 });
		expect(resolveLiveConfig({ MANABI_LIVE_WINDOW: "1600x1000" }, everythingExists, "/repo").window).toEqual({ width: 1600, height: 1000 });
	});

	it("rejects anything else with the expected form", () => {
		for (const bad of ["1920", "1920x", "x1200", "big", "1920x1200x2", "-1920x1200", "1920.5x1200"]) expect(() => parseWindowSize(bad), bad).toThrow(/MANABI_LIVE_WINDOW .*WIDTHxHEIGHT/);
	});

	it("rejects sizes too small for Obsidian's desktop layout or past the capture limit", () => {
		expect(() => parseWindowSize("320x480")).toThrow(/between 640x480 and 16000x16000/);
		expect(() => parseWindowSize("0x1200")).toThrow(/between/);
		expect(() => parseWindowSize("20000x1200")).toThrow(/between/);
	});
});

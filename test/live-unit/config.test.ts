/**
 * Live harness configuration from the environment (SDD ADR-14, plan T7.2):
 * which Obsidian binary runs, which version it must report, and when live
 * tests skip.
 */

import { describe, expect, it } from "vitest";
import { DEFAULT_OBSIDIAN_BIN, resolveLiveConfig } from "../live/config";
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

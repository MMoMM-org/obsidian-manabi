/**
 * Version guard of the live harness (SDD ADR-14, plan T7.2): live results
 * only count on an Obsidian at or above the manifest's minAppVersion, and an
 * `OBSIDIAN_ASAR` the installer ignored must not pass silently.
 */

import { describe, expect, it } from "vitest";
import { asarVersionOf, compareVersions, versionProblem } from "../live/version";

describe("compareVersions", () => {
	it.each([
		["1.13.4", "1.13.4", 0],
		["1.10.6", "1.13.4", -1],
		["1.13.10", "1.13.9", 1],
		["2.0.0", "1.99.99", 1],
		["1.13", "1.13.0", 0],
	])("%s vs %s → %i", (a, b, expected) => {
		expect(Math.sign(compareVersions(a, b))).toBe(expected);
	});
});

describe("asarVersionOf", () => {
	it("reads the version from Obsidian's asar file name", () => {
		expect(asarVersionOf("/cache/obsidian-1.13.4.asar")).toBe("1.13.4");
	});

	it.each(["/cache/obsidian-1.13.4.asar.gz", "/cache/app.asar", "/cache/obsidian-latest.asar"])("rejects %s", (file) => {
		expect(() => asarVersionOf(file)).toThrow(/obsidian-<x\.y\.z>\.asar/);
	});
});

describe("versionProblem", () => {
	const base = { minAppVersion: "1.13.4", expectVersion: null, asarVersion: null };

	it("accepts a version at or above minAppVersion", () => {
		expect(versionProblem({ ...base, appVersion: "1.13.4" })).toBeNull();
		expect(versionProblem({ ...base, appVersion: "1.15.0" })).toBeNull();
	});

	it("rejects a version below minAppVersion, naming OBSIDIAN_ASAR and the fetch script", () => {
		const problem = versionProblem({ ...base, appVersion: "1.10.6" });
		expect(problem).toMatch(/Obsidian 1\.10\.6 is below the plugin's minAppVersion 1\.13\.4/);
		expect(problem).toMatch(/OBSIDIAN_ASAR/);
		expect(problem).toMatch(/scripts\/fetch-obsidian-asar\.mjs/);
	});

	it("rejects an unknown version", () => {
		expect(versionProblem({ ...base, appVersion: "unknown" })).toMatch(/could not read/i);
	});

	it("rejects when the installer ignored the asar", () => {
		const problem = versionProblem({ ...base, appVersion: "1.15.0", asarVersion: "1.13.4" });
		expect(problem).toMatch(/OBSIDIAN_ASAR is obsidian-1\.13\.4\.asar but Obsidian runs 1\.15\.0/);
	});

	it("rejects a version other than OBSIDIAN_EXPECT_VERSION", () => {
		expect(versionProblem({ ...base, appVersion: "1.15.0", expectVersion: "1.13.4" })).toMatch(/Expected Obsidian 1\.13\.4.*runs 1\.15\.0/);
		expect(versionProblem({ ...base, appVersion: "1.13.4", expectVersion: "1.13.4", asarVersion: "1.13.4" })).toBeNull();
	});
});

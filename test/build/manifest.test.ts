// @vitest-environment node
/**
 * Release metadata — manifest targets Obsidian 1.15.0, the version the live tests run on (SDD ADR-10; decision 2026-11-12) and
 * `versions.json` is only ever written by `version-bump.mjs` (SDD
 * "Deployment View"), never by hand.
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { stampDevManifest } from "../../esbuild.shared.mjs";

const REPO_ROOT = path.resolve(__dirname, "../..");

interface Manifest {
	version: string;
	minAppVersion: string;
}

function readJson<T>(file: string): T {
	return JSON.parse(readFileSync(file, "utf8")) as T;
}

describe("manifest.json", () => {
	it("targets minAppVersion 1.15.0", () => {
		const manifest = readJson<Manifest>(path.join(REPO_ROOT, "manifest.json"));
		expect(manifest.minAppVersion).toBe("1.15.0");
	});
});

describe("version-bump.mjs", () => {
	let workDir: string;

	beforeEach(() => {
		workDir = mkdtempSync(path.join(tmpdir(), "manabi-version-bump-"));
		copyFileSync(path.join(REPO_ROOT, "version-bump.mjs"), path.join(workDir, "version-bump.mjs"));
		copyFileSync(path.join(REPO_ROOT, "manifest.json"), path.join(workDir, "manifest.json"));
		writeFileSync(path.join(workDir, "versions.json"), "{}\n");
		writeFileSync(path.join(workDir, "package.json"), JSON.stringify({ version: "9.8.7" }));
	});

	afterEach(() => {
		rmSync(workDir, { recursive: true, force: true });
	});

	it("writes versions[version] = manifest.minAppVersion and bumps the manifest version", () => {
		execFileSync(process.execPath, ["version-bump.mjs"], { cwd: workDir });

		const manifest = readJson<Manifest>(path.join(workDir, "manifest.json"));
		const versions = readJson<Record<string, string>>(path.join(workDir, "versions.json"));
		expect(manifest.version).toBe("9.8.7");
		expect(versions).toEqual({ "9.8.7": manifest.minAppVersion });
	});
});

describe("stampDevManifest (the manifest deployed into test/Manabi-Test)", () => {
	const production = JSON.parse(readFileSync(path.join(REPO_ROOT, "manifest.json"), "utf8")) as Manifest & { isDesktopOnly: boolean; minAppVersion: string };

	it("stamps only the version, so the vault plugin stays loadable on iOS (isDesktopOnly false, minAppVersion kept)", () => {
		const stamped = stampDevManifest(production, new Date("2026-11-12T16:40:59Z")) as typeof production;
		expect(stamped.version).toBe(`${production.version}-dev.20261112-1640`);
		expect({ ...stamped, version: production.version }).toEqual(production);
		expect(stamped.isDesktopOnly).toBe(false);
		expect(stamped.minAppVersion).toMatch(/^\d+\.\d+\.\d+$/);
	});

	it("does not change the manifest it is given", () => {
		const copy = { ...production };
		stampDevManifest(copy);
		expect(copy).toEqual(production);
	});
});

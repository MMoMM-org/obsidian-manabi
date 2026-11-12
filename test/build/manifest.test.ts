// @vitest-environment node
/**
 * Release metadata — manifest targets Obsidian 1.13.4, the oldest public release with declarative settings (SDD ADR-10; decision 2026-11-12) and
 * `versions.json` is only ever written by `version-bump.mjs` (SDD
 * "Deployment View"), never by hand.
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(__dirname, "../..");

interface Manifest {
	version: string;
	minAppVersion: string;
}

function readJson<T>(file: string): T {
	return JSON.parse(readFileSync(file, "utf8")) as T;
}

describe("manifest.json", () => {
	it("targets minAppVersion 1.13.4", () => {
		const manifest = readJson<Manifest>(path.join(REPO_ROOT, "manifest.json"));
		expect(manifest.minAppVersion).toBe("1.13.4");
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

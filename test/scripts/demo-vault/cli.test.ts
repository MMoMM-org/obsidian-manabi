/** Command-line helpers of the demo-vault scripts (scripts/demo-vault/cli.ts). */

import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mainCheckout, pathOption } from "../../../scripts/demo-vault/cli";

const REPO = path.resolve(__dirname, "../../..");

describe("pathOption", () => {
	it("resolves the value, falls back without the option and refuses a missing value", () => {
		expect(pathOption(["--vault", "x"], "--vault", "/fallback")).toBe(path.resolve("x"));
		expect(pathOption([], "--vault", "/fallback")).toBe("/fallback");
		expect(() => pathOption(["--vault"], "--vault", "/f")).toThrow(/--vault needs a path/);
		expect(() => pathOption(["--vault", "--out", "y"], "--vault", "/f")).toThrow(/--vault needs a path/);
		expect(() => pathOption(["--vault", ""], "--vault", "/f")).toThrow(/--vault needs a path/);
	});
});

describe("mainCheckout", () => {
	it("finds the main checkout, also from a git worktree", () => {
		const main = mainCheckout(REPO);
		expect(existsSync(path.join(main, ".git"))).toBe(true);
		expect(main.split(path.sep)).not.toContain("worktrees");
	});

	it("falls back to the given folder outside a repository", async () => {
		const dir = await mkdtemp(path.join(os.tmpdir(), "manabi-cli-"));
		try {
			expect(mainCheckout(dir)).toBe(dir);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});

/**
 * `npm run vault:seed` (T7.5 support): which sample notes go into the dev
 * vault test/Manabi-Test, which existing files are kept, and the options.
 */

import { describe, expect, it } from "vitest";
import { PLUGIN_DATA, SEED_USAGE, parseSeedArgs, planSeed, seedSummary } from "../live/seedPlan";

const FILES = { "Vocab/学生.md": "a", "Notes/Other.md": "b", [PLUGIN_DATA]: "{}", "Notes/Large.md": "x" };
const EXCLUDE = ["Notes/Large.md"];

describe("planSeed", () => {
	it("writes what is missing and keeps what exists", () => {
		const plan = planSeed(FILES, new Set(["Notes/Other.md"]), { force: false, exclude: EXCLUDE });
		expect(plan).toEqual([
			{ path: "Vocab/学生.md", action: "write" },
			{ path: "Notes/Other.md", action: "keep", reason: "exists" },
			{ path: PLUGIN_DATA, action: "write" },
			{ path: "Notes/Large.md", action: "skip", reason: "excluded" },
		]);
	});

	it("overwrites existing notes with --force, but never the user's plugin settings", () => {
		const plan = planSeed(FILES, new Set(["Notes/Other.md", PLUGIN_DATA]), { force: true, exclude: EXCLUDE });
		expect(plan.map((p) => [p.path, p.action])).toEqual([
			["Vocab/学生.md", "write"],
			["Notes/Other.md", "overwrite"],
			[PLUGIN_DATA, "keep"],
			["Notes/Large.md", "skip"],
		]);
		expect(plan.find((p) => p.path === PLUGIN_DATA)?.reason).toBe("your plugin settings");
	});

	it("plans NFC paths and matches existing ones in NFC (no NFD duplicates on macOS)", () => {
		const nfd = "Vocab/学生/ガ.md".normalize("NFD");
		const plan = planSeed({ [nfd]: "a" }, new Set(["Vocab/学生/ガ.md".normalize("NFD")]), { force: false, exclude: [] });
		expect(plan).toEqual([{ path: "Vocab/学生/ガ.md".normalize("NFC"), action: "keep", reason: "exists" }]);
		expect(plan[0]?.path).not.toBe(nfd);
	});
});

describe("seedSummary", () => {
	it("counts each action", () => {
		const plan = planSeed(FILES, new Set(["Notes/Other.md"]), { force: false, exclude: EXCLUDE });
		expect(seedSummary(plan, false)).toBe("2 written, 0 overwritten, 1 kept, 1 skipped");
		expect(seedSummary(plan, true)).toBe("dry run: 2 to write, 0 to overwrite, 1 kept, 1 skipped");
	});
});

describe("parseSeedArgs", () => {
	it("reads --force and --dry-run, ignores npm's lone --", () => {
		expect(parseSeedArgs([])).toEqual({ force: false, dryRun: false, help: false });
		expect(parseSeedArgs(["--", "--dry-run", "--force"])).toEqual({ force: true, dryRun: true, help: false });
		expect(parseSeedArgs(["-h"]).help).toBe(true);
		expect(SEED_USAGE).toMatch(/npm run vault:seed -- \[--force\] \[--dry-run\]/);
	});

	it("rejects anything else with the usage", () => {
		expect(() => parseSeedArgs(["--forse"])).toThrow(/Unknown option --forse[\s\S]*vault:seed/);
	});
});

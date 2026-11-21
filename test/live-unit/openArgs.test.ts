/**
 * Options of `npm run live:open` (inspect the plugin by hand in a
 * throw-away Obsidian): which vault, and whether it is kept.
 */

import { describe, expect, it } from "vitest";
import { OPEN_USAGE, parseOpenArgs } from "../live/openArgs";

describe("parseOpenArgs", () => {
	it("defaults to the screenshot vault, removed afterwards", () => {
		expect(parseOpenArgs([])).toEqual({ empty: false, demo: false, keep: false, help: false });
	});

	it("reads --empty and --keep in any order, and ignores npm's lone --", () => {
		expect(parseOpenArgs(["--", "--keep", "--empty"])).toEqual({ empty: true, demo: false, keep: true, help: false });
		expect(parseOpenArgs(["--empty"])).toEqual({ empty: true, demo: false, keep: false, help: false });
	});

	it("reads --demo (npm run demo:open) and refuses it together with --empty", () => {
		expect(parseOpenArgs(["--", "--demo", "--keep"])).toEqual({ empty: false, demo: true, keep: true, help: false });
		expect(() => parseOpenArgs(["--demo", "--empty"])).toThrow(/--empty and --demo exclude each other/);
		expect(OPEN_USAGE).toContain("--demo");
	});

	it("answers --help / -h with the usage", () => {
		expect(parseOpenArgs(["-h"]).help).toBe(true);
		expect(parseOpenArgs(["--help", "--keep"]).help).toBe(true);
		expect(OPEN_USAGE).toMatch(/npm run live:open -- \[--empty \| --demo\] \[--keep\]/);
	});

	it("rejects anything else with the usage", () => {
		expect(() => parseOpenArgs(["--emtpy"])).toThrow(/Unknown option --emtpy[\s\S]*npm run live:open/);
		expect(() => parseOpenArgs(["vault"])).toThrow(/Unknown option vault/);
	});
});

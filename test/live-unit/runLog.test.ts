/**
 * Live run log (plan T7.3): the reporter writes every test result, error
 * stack and console line to one file and keeps the terminal to two lines.
 */

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { TestCase, TestModule } from "vitest/node";
import { existsSync } from "node:fs";
import { LiveLogReporter, MAX_LOG_LINE, liveConsoleFilter, logStamp } from "../live/runLog";

let dir: string;

beforeEach(async () => {
	dir = path.join(await mkdtemp(path.join(tmpdir(), "manabi-live-log-")), "output");
});

afterEach(async () => {
	await rm(path.dirname(dir), { recursive: true, force: true });
});

function testCase(fullName: string, state: string, errors: Array<{ message: string; stack?: string }> = [], duration?: number): TestCase {
	return { fullName, result: () => ({ state, errors }), diagnostic: () => (duration === undefined ? undefined : { duration }) } as unknown as TestCase;
}

describe("logStamp", () => {
	it("is sortable and file-name safe", () => {
		expect(logStamp(new Date("2026-11-12T10:31:05.123Z"))).toBe("2026-11-12T10-31-05");
	});
});

describe("liveConsoleFilter", () => {
	it("lets only the launch and run-log lines reach the terminal", () => {
		expect(liveConsoleFilter("[live] Obsidian 1.15.0 (1.15.0) on /tmp/v; log /tmp/o.log")).toBeUndefined();
		expect(liveConsoleFilter("[live] run log: x")).toBeUndefined();
		expect(liveConsoleFilter("[live] LINK-EVENTS {}")).toBe(false);
		expect(liveConsoleFilter("anything else")).toBe(false);
	});
});

describe("LiveLogReporter", () => {
	it("writes modules, results with durations, error stacks, console lines and a summary; announces the file twice", async () => {
		const said: string[] = [];
		const reporter = new LiveLogReporter({ dir, now: () => new Date("2026-11-12T10:31:05Z"), announce: (l) => void said.push(l) });
		expect(reporter.file).toBe(path.join(dir, "live-2026-11-12T10-31-05.log"));
		expect(existsSync(dir), "nothing written before the run starts").toBe(false);

		reporter.onInit();
		reporter.onTestModuleStart({ moduleId: path.join(process.cwd(), "test/live/form.test.ts") } as TestModule);
		reporter.onUserConsoleLog({ content: "[live] LINK-EVENTS {\"hover\":{}}\n", type: "stdout" });
		reporter.onTestCaseResult(testCase("live forms > AC-2.1: opens", "passed", [], 1234.4));
		reporter.onTestCaseResult(testCase("live forms > AC-18.1: IME", "failed", [{ message: "Timed out", stack: "Error: Timed out\n    at form.test.ts:152" }]));
		reporter.onTestCaseResult(testCase("live screenshots > x", "skipped"));
		reporter.onTestModuleEnd({
			moduleId: path.join(process.cwd(), "test/live/mobile.test.ts"),
			errors: () => [],
			children: { allSuites: () => [{ fullName: "live form on the phone layout", errors: () => [{ message: "Timed out", stack: "Error: Timed out\n    at emulatePhone" }] }][Symbol.iterator]() },
		} as unknown as TestModule);
		reporter.onTestRunEnd([], [{ message: "boom" }]);

		const log = await readFile(reporter.file, "utf8");
		expect(log).toContain("# Manabi live run 2026-11-12T10:31:05.000Z");
		expect(log).toContain(`== ${path.join("test", "live", "form.test.ts")}`);
		expect(log).toContain('  [stdout] [live] LINK-EVENTS {"hover":{}}\n');
		expect(log).toContain("PASSED live forms > AC-2.1: opens (1234 ms)");
		expect(log).toContain("FAILED live forms > AC-18.1: IME\n    Error: Timed out\n        at form.test.ts:152");
		expect(log).toContain("SKIPPED live screenshots > x");
		expect(log).toContain("UNHANDLED     boom");
		expect(log).toContain("SUITE ERROR live form on the phone layout (its tests are reported as skipped)\n    Error: Timed out\n        at emulatePhone");
		expect(log).toContain("# 1 passed, 1 failed, 1 skipped, 1 suite errors (beforeAll/afterAll), 1 unhandled errors");
		expect(said).toEqual([`[live] run log: ${reporter.file}`, `[live] 1 passed, 1 failed, 1 skipped, 1 suite errors (beforeAll/afterAll), 1 unhandled errors. Full log: ${reporter.file}`]);
	});

	it("cuts a console entry over the line cap", async () => {
		const reporter = new LiveLogReporter({ dir, announce: () => undefined });
		reporter.onInit();
		reporter.onUserConsoleLog({ content: "x".repeat(MAX_LOG_LINE + 5), type: "stdout" });
		const log = await readFile(reporter.file, "utf8");
		expect(log).toContain(`${"x".repeat(MAX_LOG_LINE)}… [5 more characters cut]`);
		expect(log).not.toContain("x".repeat(MAX_LOG_LINE + 1));
	});
});

/**
 * Run log of the live tests (plan T7.3): a vitest reporter that writes the
 * whole run — every test with its result, errors with stacks, and all
 * console output of the tests — to test/live/output/live-<timestamp>.log,
 * so the terminal stays short and the log can be sent back as one file.
 * vitest.live.config.ts keeps console output off the terminal
 * (`liveConsoleFilter`) except the launch lines.
 */

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Reporter, TestCase, TestModule } from "vitest/node";

export interface RunLogOptions {
	/** Folder of the log (created if missing). */
	dir: string;
	now?: () => Date;
	/** Prints a line to the terminal (default: stdout). */
	announce?: (line: string) => void;
}

/** `2026-11-12T10-31-05` — sortable and safe in file names. */
export function logStamp(date: Date): string {
	return date.toISOString().slice(0, 19).replace(/:/g, "-");
}

/** Terminal console filter: only the `[live] Obsidian …` launch lines reach the terminal; everything is in the log. */
export function liveConsoleFilter(content: string): false | undefined {
	return content.startsWith("[live] Obsidian") || content.startsWith("[live] run log") ? undefined : false;
}

interface Counts {
	passed: number;
	failed: number;
	skipped: number;
}

export class LiveLogReporter implements Reporter {
	readonly file: string;
	private readonly announce: (line: string) => void;
	private readonly now: () => Date;
	private readonly counts: Counts = { passed: 0, failed: 0, skipped: 0 };
	private readonly dir: string;
	private hookErrors = 0;

	constructor(options: RunLogOptions) {
		this.now = options.now ?? (() => new Date());
		this.file = path.join(options.dir, `live-${logStamp(this.now())}.log`);
		this.announce = options.announce ?? ((line) => void process.stdout.write(`${line}\n`));
		this.dir = options.dir;
	}

	/** Creates the log when the run starts (loading the config alone writes nothing). */
	onInit(): void {
		mkdirSync(this.dir, { recursive: true });
		writeFileSync(this.file, `# Manabi live run ${this.now().toISOString()}\n# node ${process.version}, ${process.platform}\n`);
		this.announce(`[live] run log: ${this.file}`);
	}

	onTestModuleStart(module: TestModule): void {
		this.append(`\n== ${path.relative(process.cwd(), module.moduleId)}`);
	}

	/**
	 * Errors of the file itself and of its suites (a failing beforeAll or
	 * afterAll): vitest then reports the tests as skipped, so without this the
	 * reason would not be in the log.
	 */
	onTestModuleEnd(module: TestModule): void {
		const sources: Array<{ name: string; errors: ReadonlyArray<{ message: string; stack?: string }> }> = [
			{ name: path.relative(process.cwd(), module.moduleId), errors: module.errors() },
			...[...module.children.allSuites()].map((suite) => ({ name: suite.fullName, errors: suite.errors() })),
		];
		for (const { name, errors } of sources) {
			for (const error of errors) {
				this.hookErrors++;
				this.append(`SUITE ERROR ${name} (its tests are reported as skipped)\n${indent(error.stack ?? error.message)}`);
			}
		}
	}

	onUserConsoleLog(log: { content: string; type: string }): void {
		this.append(`  [${log.type}] ${capLine(log.content.replace(/\n$/, ""))}`);
	}

	onTestCaseResult(testCase: TestCase): void {
		const result = testCase.result();
		const state = result.state === "passed" || result.state === "failed" ? result.state : "skipped";
		this.counts[state]++;
		const duration = testCase.diagnostic()?.duration;
		const time = duration === undefined ? "" : ` (${Math.round(duration)} ms)`;
		this.append(`${state.toUpperCase()} ${testCase.fullName}${time}`);
		for (const error of result.errors ?? []) this.append(indent(error.stack ?? error.message));
	}

	onTestRunEnd(_modules: ReadonlyArray<TestModule>, errors: ReadonlyArray<{ message: string; stack?: string }>): void {
		for (const error of errors) this.append(`UNHANDLED ${indent(error.stack ?? error.message)}`);
		const { passed, failed, skipped } = this.counts;
		const extra = [this.hookErrors > 0 ? `${this.hookErrors} suite errors (beforeAll/afterAll)` : "", errors.length > 0 ? `${errors.length} unhandled errors` : ""].filter(Boolean);
		const summary = [`${passed} passed, ${failed} failed, ${skipped} skipped`, ...extra].join(", ");
		this.append(`\n# ${summary}`);
		this.announce(`[live] ${summary}. Full log: ${this.file}`);
	}

	private append(text: string): void {
		appendFileSync(this.file, `${text}\n`);
	}
}

/** Longest console entry kept in the log, so one huge dump cannot swamp it. */
export const MAX_LOG_LINE = 20_000;

function capLine(text: string): string {
	return text.length <= MAX_LOG_LINE ? text : `${text.slice(0, MAX_LOG_LINE)}… [${text.length - MAX_LOG_LINE} more characters cut]`;
}

function indent(text: string): string {
	return text
		.split("\n")
		.map((line) => `    ${line}`)
		.join("\n");
}

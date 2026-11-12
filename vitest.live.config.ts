import path from "node:path";
import { defineConfig } from "vitest/config";
import { LiveLogReporter, liveConsoleFilter } from "./test/live/runLog";

/**
 * Live tests (docs/live-testing.md): one Obsidian at a time — files run one
 * after another in a single forked worker, in a fixed order. The whole run
 * goes to test/live/output/live-<timestamp>.log; the terminal shows the
 * progress, the launch lines and the summary.
 */
export default defineConfig({
	test: {
		globals: true,
		environment: "node",
		include: ["test/live/**/*.test.ts"],
		testTimeout: 90_000,
		hookTimeout: 30_000,
		fileParallelism: false,
		pool: "forks",
		poolOptions: { forks: { singleFork: true } },
		maxWorkers: 1,
		minWorkers: 1,
		sequence: { shuffle: false, concurrent: false },
		onConsoleLog: liveConsoleFilter,
		reporters: ["default", new LiveLogReporter({ dir: path.join(__dirname, "test/live/output") })],
	},
});

// Phase gate: src/core/** mutation score >= 85 % (SDD "Quality Requirements /
// Test gates"). Stryker has no CLI flag for thresholds, so this run extends the
// base config with its own mutate set and break threshold.
// @ts-check
import base from "./stryker.config.mjs";

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
	...base,
	mutate: ["src/core/**/*.ts", "!src/**/*.d.ts"],
	thresholds: { high: 90, low: 85, break: 85 },
	htmlReporter: { fileName: "reports/mutation/core.html" },
};

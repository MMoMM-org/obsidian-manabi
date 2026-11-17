// Kinds gate: src/kinds/** mutation score >= 80 % (SDD "Quality Requirements /
// Test gates"). Extends the base config; see stryker.core.config.mjs.
// @ts-check
import base from "./stryker.config.mjs";

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
	...base,
	mutate: ["src/kinds/**/*.ts", "!src/**/*.d.ts"],
	thresholds: { high: 90, low: 80, break: 80 },
	htmlReporter: { fileName: "reports/mutation/kinds.html" },
};

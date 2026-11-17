// Module gate: the SDD's 90 % mutation targets (romaji, codes, aliases,
// flashcard, template engine; solution.md "Quality Requirements / Test gates").
// Extends the base config; see stryker.core.config.mjs.
// @ts-check
import base from "./stryker.config.mjs";

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
	...base,
	mutate: ["src/core/romaji.ts", "src/core/codes.ts", "src/core/aliases.ts", "src/core/flashcard.ts", "src/core/template/engine.ts"],
	thresholds: { high: 95, low: 90, break: 90 },
	htmlReporter: { fileName: "reports/mutation/modules.html" },
};

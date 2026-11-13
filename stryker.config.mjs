// Mutation testing for the pure layers (SDD "Quality Requirements / Test gates"):
// end-of-phase gate, core/** >= 85 %, kinds/** >= 80 %. `break` fails the run
// below the lower of the two targets; per-module targets are checked in review.
// @ts-check

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
	testRunner: "vitest",
	// `related: false`: the dry run executes the whole suite, so an empty mutate
	// set (before core/kinds exist) completes instead of failing with "No tests
	// were executed". perTest coverage still limits each mutant to its tests.
	vitest: { configFile: "vitest.config.ts", related: false },
	mutate: ["src/core/**/*.ts", "src/kinds/**/*.ts", "!src/**/*.d.ts"],
	coverageAnalysis: "perTest",
	thresholds: { high: 90, low: 85, break: 80 },
	reporters: ["clear-text", "progress", "html"],
	htmlReporter: { fileName: "reports/mutation/index.html" },
	tempDirName: ".stryker-tmp",
	// Keep the sandbox copy to what tests need; the docker home holds live,
	// rotating files that vanish mid-copy. Docs stay out except the PRD, which
	// the traceability gate reads, and the configuration page, which
	// test/docs/configuration.test.ts reads (`/docs/**` so the re-includes apply).
	ignorePatterns: [
		"/claude-docker/",
		"/claude-docker-home/",
		// Local MCP config, unreadable inside the Claude Code host sandbox (EPERM on copy).
		"/.mcp.json",
		"/build/",
		"/.obsidian-cache/",
		"/coverage/",
		"/reports/",
		"/docs/**",
		"!/docs/XDD/specs/**/requirements.md",
		"!/docs/configuration.md",
		"/test/Manabi-Test/",
		"/test/live/",
	],
};

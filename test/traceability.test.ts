/**
 * Traceability gate (SDD ADR-14; Quality Requirements / Test gates): every PRD
 * acceptance criterion needs a test whose `it`/`test`/`describe` title names its
 * id (`AC-N.k`) or a recorded row in `test/manual/results.md`.
 *
 * Report mode (default) prints the uncovered ids and passes. Strict mode
 * (`TRACEABILITY_STRICT=1`) fails while any id is uncovered; it becomes the
 * default in T7.6.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	EXPECTED_AC_COUNT,
	collectFromTests,
	collectManual,
	computeUncovered,
	formatReport,
	gateFailure,
	parseRequirements,
} from "./traceability/lib";

const ROOT = path.resolve(__dirname, "..");
const REQUIREMENTS = path.join(ROOT, "docs/XDD/specs/001-manabi-core/requirements.md");
const MANUAL_RESULTS = path.join(__dirname, "manual/results.md");
const STRICT = process.env.TRACEABILITY_STRICT === "1";

function testSources(): string[] {
	return readdirSync(__dirname, { recursive: true, encoding: "utf8" })
		.filter((file) => file.endsWith(".test.ts"))
		.map((file) => readFileSync(path.join(__dirname, file), "utf8"));
}

describe("traceability gate", () => {
	it("every acceptance criterion has a test or manual record", () => {
		const all = parseRequirements(readFileSync(REQUIREMENTS, "utf8"));
		const covered = new Set([...collectFromTests(testSources()), ...collectManual(readFileSync(MANUAL_RESULTS, "utf8"))]);
		const uncovered = computeUncovered(all, covered);

		console.log(`${formatReport(all, uncovered)}\n  Mode: ${STRICT ? "strict" : "report (TRACEABILITY_STRICT=1 to enforce)"}`);

		expect(all).toHaveLength(EXPECTED_AC_COUNT);
		expect(gateFailure(uncovered, STRICT)).toBeNull();
	});
});

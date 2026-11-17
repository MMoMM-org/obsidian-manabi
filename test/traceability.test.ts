/**
 * Traceability gate (SDD ADR-14; Quality Requirements / Test gates): every PRD
 * acceptance criterion needs a test whose `it`/`test`/`describe` title names its
 * id (`AC-N.k`) or, for the device-only criteria (`MANUAL_ACS`), recorded rows in
 * `test/manual/results.md` for every device.
 *
 * Report mode prints the open items and passes. Strict mode also fails on
 * uncovered ids, ids in test titles the PRD does not define, and unrecorded or
 * failing manual device rows. `TRACEABILITY_STRICT=1`/`0` forces a mode; unset,
 * `STRICT_BY_DEFAULT` (test/traceability/lib.ts) decides: strict since T7.7.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	EXPECTED_AC_COUNT,
	MANUAL_ACS,
	collectFromTests,
	computeUncovered,
	coveredIds,
	evaluateManual,
	formatFindings,
	formatReport,
	gateFailure,
	parseManualRows,
	parseRequirements,
	resolveStrict,
	unknownIds,
} from "./traceability/lib";

const ROOT = path.resolve(__dirname, "..");
const REQUIREMENTS = path.join(ROOT, "docs/XDD/specs/001-manabi-core/requirements.md");
const MANUAL_RESULTS = path.join(__dirname, "manual/results.md");
const STRICT = resolveStrict(process.env.TRACEABILITY_STRICT);

function testSources(): string[] {
	return readdirSync(__dirname, { recursive: true, encoding: "utf8" })
		.filter((file) => file.endsWith(".test.ts"))
		.map((file) => readFileSync(path.join(__dirname, file), "utf8"));
}

describe("traceability gate", () => {
	it("every acceptance criterion has a test or manual record", () => {
		const all = parseRequirements(readFileSync(REQUIREMENTS, "utf8"));
		const fromTests = collectFromTests(testSources());
		const manual = evaluateManual(parseManualRows(readFileSync(MANUAL_RESULTS, "utf8")), MANUAL_ACS);
		const uncovered = computeUncovered(all, coveredIds(fromTests, manual.covered, MANUAL_ACS));
		const findings = { uncovered, unknown: unknownIds(fromTests, all), unrecorded: manual.unrecorded, failing: manual.failing };

		const details = formatFindings(findings);
		const mode = STRICT ? "strict" : "report (TRACEABILITY_STRICT=1 to enforce)";
		console.log(`${formatReport(all, uncovered)}${details ? `\n${details}` : ""}\n  Mode: ${mode}`);

		expect(all).toHaveLength(EXPECTED_AC_COUNT);
		expect(gateFailure(findings, STRICT)).toBeNull();
	});
});

/**
 * Traceability gate library (SDD ADR-14; Quality Requirements / Test gates).
 *
 * Sample sources below use feature numbers ≥ 90 and sit inside string literals,
 * which the collector never reads as titles: the real gate scans this file too
 * and finds no ids in it (pinned below), so neither coverage nor the T7.6
 * unknown-id check sees the fixtures.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	EXPECTED_AC_COUNT,
	collectFromTests,
	collectManual,
	computeUncovered,
	formatReport,
	gateFailure,
	maskLiterals,
	parseRequirements,
} from "./lib";

const REQUIREMENTS = path.resolve(__dirname, "../../docs/XDD/specs/001-manabi-core/requirements.md");

describe("parseRequirements", () => {
	it("numbers acceptance-criteria bullets per feature heading", () => {
		const markdown = [
			"## Feature Requirements",
			"- [x] checklist item outside any feature",
			"#### Feature 1: Vault initialisation",
			"- **Acceptance Criteria:**",
			"  - [ ] Given A, Then B",
			"  - [x] Given C, Then D (ticked criteria still count)",
			"    - [ ] nested bullet is not a criterion",
			"#### Feature 2: Shared behaviour",
			"- **Acceptance Criteria:**",
			"  - [ ] Given E, Then F",
			"### Could Have Features",
			"- **Offline lookup:** not a criterion",
		].join("\n");

		expect(parseRequirements(markdown)).toEqual(["AC-1.1", "AC-1.2", "AC-2.1"]);
	});

	it("accepts upper-case ticks and CRLF line endings", () => {
		const markdown = "#### Feature 4: X\r\n  - [X] ticked\r\n  - [ ] open\r\n";

		expect(parseRequirements(markdown)).toEqual(["AC-4.1", "AC-4.2"]);
	});

	it("ignores bullets before the first feature heading", () => {
		expect(parseRequirements("  - [ ] orphan\n#### Feature 3: X\n  - [ ] kept")).toEqual(["AC-3.1"]);
	});

	it("returns nothing for a document without features", () => {
		expect(parseRequirements("")).toEqual([]);
	});

	it("extracts all 113 criteria from the real PRD", () => {
		const ids = parseRequirements(readFileSync(REQUIREMENTS, "utf8"));

		expect(EXPECTED_AC_COUNT).toBe(113);
		expect(ids).toHaveLength(EXPECTED_AC_COUNT);
		expect(new Set(ids).size).toBe(EXPECTED_AC_COUNT);
		expect(ids[0]).toBe("AC-1.1");
		expect(ids.at(-1)).toBe("AC-22.1");
	});
});

describe("maskLiterals", () => {
	it("drops line and block comments and replaces string literals by indexed placeholders", () => {
		const source = 'a("x // y"); // gone\n/* gone "z" */ b(\'q\\\'s\', `t`);';

		const { code, literals } = maskLiterals(source);

		expect(literals).toEqual(["x // y", "q\\'s", "t"]);
		expect(code).toBe('a(\u00000\u0000); \n b(\u00001\u0000, \u00002\u0000);');
	});

	it("keeps an unterminated literal as text to the end", () => {
		expect(maskLiterals('it("open')).toEqual({ code: "it(\u00000\u0000", literals: ["open"] });
	});
});

describe("collectFromTests", () => {
	it("finds ids in it, test and describe titles with any quote style", () => {
		const source = [
			`describe("AC-90.1 vault setup", () => {`,
			`  it('AC-90.2 creates folders', () => {});`,
			"  test(`AC-90.3 is idempotent`, () => {});",
			`});`,
		].join("\n");

		expect([...collectFromTests([source])].sort()).toEqual(["AC-90.1", "AC-90.2", "AC-90.3"]);
	});

	it("finds several ids in one title", () => {
		expect(collectFromTests([`it("AC-91.4 AC-91.12 both hold", () => {});`])).toEqual(
			new Set(["AC-91.4", "AC-91.12"]),
		);
	});

	it("handles modifiers, each tables and multi-file input", () => {
		const sources = [
			`it.each(SAMPLES)("AC-92.1 flags $rule", () => {});`,
			`describe.skip("AC-92.2 later", () => {});\nit.only("AC-92.3 focus", () => {});`,
		];

		expect(collectFromTests(sources)).toEqual(new Set(["AC-92.1", "AC-92.2", "AC-92.3"]));
	});

	it("ignores ids outside titles: comments, bodies, other calls", () => {
		const source = [
			`/** Backs AC-93.1 */`,
			`// AC-93.2 mentioned in a comment`,
			`it("creates folders", () => {`,
			`  expect(label).toBe("AC-93.3");`,
			`  split("AC-93.4");`,
			`});`,
		].join("\n");

		expect(collectFromTests([source])).toEqual(new Set());
	});

	it("ignores look-alike calls: methods, commented-out tests, test code inside strings", () => {
		const source = [
			`expect(/x/.test("AC-93.5 foo")).toBe(true);`,
			`suite.it("AC-93.6 not vitest");`,
			`$it("AC-93.7 prefixed");`,
			`// it("AC-93.8 old")`,
			`/* describe("AC-93.9 old") */`,
			`it("parses", () => { parse("it('AC-93.10')"); });`,
		].join("\n");

		expect(collectFromTests([source])).toEqual(new Set());
	});

	it("finds titles after nested each arguments and tagged-template tables", () => {
		const sources = [
			`it.each(rows.map((r) => r))("AC-92.4 nested", () => {});`,
			"it.each`a | b`(\"AC-92.5 table\", () => {});",
			`it.skipIf(isMobile())("AC-92.6 desktop only", () => {});`,
		];

		expect(collectFromTests(sources)).toEqual(new Set(["AC-92.4", "AC-92.5", "AC-92.6"]));
	});

	it("misses titles that are not a literal directly in the call (documented limit)", () => {
		const sources = [
			`const title = "AC-92.7 via variable"; it(title, () => {});`,
			`it.each(f(g(h())))("AC-92.8 deeper nesting", () => {});`,
		];

		expect(collectFromTests(sources)).toEqual(new Set());
	});

	it("finds no ids in this file: fixtures live in strings", () => {
		expect(collectFromTests([readFileSync(__filename, "utf8")])).toEqual(new Set());
	});
});

describe("collectManual", () => {
	const header = [
		"| AC | Procedure | Device | Obsidian | Result | Date |",
		"|----|-----------|--------|----------|--------|------|",
	];

	it("counts rows with a pass or fail result and a date", () => {
		const markdown = [
			...header,
			"| AC-94.1 | type with IME | iPhone 15 | 1.14.4 | pass | 2026-11-07 |",
			"| AC-94.2 | keyboard | Pixel 8 | 1.14.4 | FAIL: covered | 2026-11-08 |",
		].join("\n");

		expect(collectManual(markdown)).toEqual(new Set(["AC-94.1", "AC-94.2"]));
	});

	it("does not count skeleton rows without a recorded result", () => {
		const markdown = [
			...header,
			"| AC-95.1 | type with IME |  |  |  |  |",
			"| AC-95.2 | keyboard | Pixel 8 | 1.14.4 | pass |  |",
			"| AC-95.3 | keyboard | Pixel 8 | 1.14.4 | pending | 2026-11-07 |",
		].join("\n");

		expect(collectManual(markdown)).toEqual(new Set());
	});

	it("reads CRLF tables", () => {
		const markdown = [...header, "| AC-94.3 | x | iPad | 1.14.4 | pass | 2026-11-07 |"].join("\r\n");

		expect(collectManual(markdown)).toEqual(new Set(["AC-94.3"]));
	});

	it("ignores ids in prose outside the table", () => {
		expect(collectManual("AC-96.1 pass 2026-11-07\n")).toEqual(new Set());
	});
});

describe("computeUncovered", () => {
	it("keeps the requirement order and drops covered ids", () => {
		const all = ["AC-1.1", "AC-1.2", "AC-2.1", "AC-10.1"];

		expect(computeUncovered(all, new Set(["AC-2.1", "AC-99.9"]))).toEqual(["AC-1.1", "AC-1.2", "AC-10.1"]);
	});

	it("returns everything when nothing is covered and nothing when all is", () => {
		const all = ["AC-1.1", "AC-1.2"];

		expect(computeUncovered(all, new Set())).toEqual(all);
		expect(computeUncovered(all, new Set(all))).toEqual([]);
	});
});

describe("formatReport", () => {
	it("summarises counts and groups uncovered ids per feature", () => {
		const all = ["AC-1.1", "AC-1.2", "AC-2.1", "AC-3.1"];

		const report = formatReport(all, ["AC-1.1", "AC-1.2", "AC-3.1"]);

		expect(report.split("\n")).toEqual([
			"Traceability: 1/4 acceptance criteria covered, 3 uncovered",
			"  Feature 1 (2/2 uncovered): AC-1.1, AC-1.2",
			"  Feature 3 (1/1 uncovered): AC-3.1",
		]);
	});

	it("reports full coverage in one line", () => {
		expect(formatReport(["AC-1.1"], [])).toBe("Traceability: 1/1 acceptance criteria covered, 0 uncovered");
	});
});

describe("gateFailure", () => {
	it("fails only in strict mode and only when something is uncovered", () => {
		expect(gateFailure(["AC-1.1"], false)).toBeNull();
		expect(gateFailure([], true)).toBeNull();
		expect(gateFailure(["AC-1.1", "AC-2.3"], true)).toBe("2 acceptance criteria lack a test or manual record");
	});
});

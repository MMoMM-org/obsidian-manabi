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
	MANUAL_ACS,
	STRICT_BY_DEFAULT,
	collectFromTests,
	computeUncovered,
	coveredIds,
	evaluateManual,
	formatFindings,
	formatReport,
	gateFailure,
	maskLiterals,
	parseManualRows,
	parseRequirements,
	resolveStrict,
	unknownIds,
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

	it("extracts all 115 criteria from the real PRD", () => {
		const ids = parseRequirements(readFileSync(REQUIREMENTS, "utf8"));

		expect(EXPECTED_AC_COUNT).toBe(115);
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

describe("parseManualRows", () => {
	const header = [
		"| AC | Procedure | Device | Obsidian | Result | Date |",
		"|----|-----------|--------|----------|--------|------|",
	];

	it("reads every table row, recorded or not, with id, device, result and date", () => {
		const markdown = [
			...header,
			"| AC-94.1 | type with IME | iPhone 15 | 1.14.4 | pass | 2026-11-07 |",
			"| AC-94.2 | keyboard |  |  |  |  |",
		].join("\n");

		expect(parseManualRows(markdown)).toEqual([
			{ ac: "AC-94.1", device: "iPhone 15", result: "pass", date: "2026-11-07" },
			{ ac: "AC-94.2", device: "", result: "", date: "" },
		]);
	});

	it("reads CRLF tables and one row per id when a row names several", () => {
		const markdown = [...header, "| AC-94.3 AC-94.4 | x | iPad | 1.14.4 | pass | 2026-11-07 |"].join("\r\n");

		expect(parseManualRows(markdown).map((row) => row.ac)).toEqual(["AC-94.3", "AC-94.4"]);
	});

	it("ignores ids in prose outside the table", () => {
		expect(parseManualRows("AC-96.1 pass 2026-11-07\n")).toEqual([]);
	});
});

describe("evaluateManual", () => {
	const manual = ["AC-94.1", "AC-94.2"];
	const row = (ac: string, device: string, result: string, date: string) => ({ ac, device, result, date });

	it("covers a manual AC when every device row has a dated pass", () => {
		const rows = [row("AC-94.1", "iOS", "pass", "2026-11-07"), row("AC-94.1", "Android", "Pass: ok", "2026-11-08")];

		expect(evaluateManual(rows, manual)).toEqual({ covered: new Set(["AC-94.1"]), unrecorded: [], failing: [] });
	});

	it("does not cover an AC without rows", () => {
		expect(evaluateManual([], manual).covered).toEqual(new Set());
	});

	it("reports each unrecorded device row and leaves its AC uncovered", () => {
		const rows = [
			row("AC-94.1", "iOS", "pass", "2026-11-07"),
			row("AC-94.1", "Android", "", ""),
			row("AC-94.2", "iOS", "pass", ""),
			row("AC-94.2", "Android", "pending", "2026-11-07"),
		];

		const result = evaluateManual(rows, manual);

		expect(result.covered).toEqual(new Set());
		expect(result.unrecorded).toEqual(["AC-94.1 on Android", "AC-94.2 on iOS", "AC-94.2 on Android"]);
	});

	it("names a row without a device", () => {
		expect(evaluateManual([row("AC-94.1", "", "", "")], manual).unrecorded).toEqual(["AC-94.1 on (no device)"]);
	});

	it("leaves an AC uncovered while a device's latest dated row is a fail", () => {
		const rows = [row("AC-94.1", "iOS", "pass", "2026-11-09"), row("AC-94.1", "iOS", "fail: submits", "2026-11-07")];
		const failing = [row("AC-94.2", "iOS", "pass", "2026-11-07"), row("AC-94.2", "iOS", "FAIL", "2026-11-08")];

		const result = evaluateManual([...rows, ...failing], manual);

		expect(result.covered).toEqual(new Set(["AC-94.1"]));
		expect(result.failing).toEqual(["AC-94.2 on iOS"]);
		expect(result.unrecorded).toEqual([]);
	});

	it("breaks a same-day tie for one device in favour of the later row", () => {
		const passThenFail = [row("AC-94.1", "iOS", "pass", "2026-11-07"), row("AC-94.1", "iOS", "fail", "2026-11-07")];
		const failThenPass = [row("AC-94.2", "iOS", "fail", "2026-11-07"), row("AC-94.2", "iOS", "pass", "2026-11-07")];

		const result = evaluateManual([...passThenFail, ...failThenPass], manual);

		expect(result.failing).toEqual(["AC-94.1 on iOS"]);
		expect(result.covered).toEqual(new Set(["AC-94.2"]));
	});

	it("matches devices by exact label, so a renamed device does not supersede an earlier fail", () => {
		const rows = [row("AC-94.1", "iOS", "fail", "2026-11-07"), row("AC-94.1", "iPhone", "pass", "2026-11-08")];

		const result = evaluateManual(rows, manual);

		expect(result.failing).toEqual(["AC-94.1 on iOS"]);
		expect(result.covered).toEqual(new Set());
	});

	it("ignores rows for ids that are not manual", () => {
		expect(evaluateManual([row("AC-95.1", "iOS", "pass", "2026-11-07")], manual).covered).toEqual(new Set());
	});

	it("names the three device-only criteria of the PRD", () => {
		expect(MANUAL_ACS).toEqual(["AC-18.1", "AC-18.3", "AC-18.4"]);
	});
});

describe("coveredIds", () => {
	it("counts manual ACs only through manual results, never through automated titles", () => {
		const fromTests = new Set(["AC-97.1", "AC-97.2"]);

		expect(coveredIds(fromTests, new Set(["AC-97.3"]), ["AC-97.2", "AC-97.3"])).toEqual(new Set(["AC-97.1", "AC-97.3"]));
	});
});

describe("unknownIds", () => {
	it("lists ids named in tests that the PRD does not define, sorted naturally", () => {
		const all = ["AC-1.1", "AC-1.2"];

		expect(unknownIds(new Set(["AC-1.2", "AC-10.1", "AC-1.9", "AC-1.1"]), all)).toEqual(["AC-1.9", "AC-10.1"]);
		expect(unknownIds(new Set(["AC-1.1"]), all)).toEqual([]);
	});
});

describe("resolveStrict", () => {
	it("follows the env switch and falls back to the default", () => {
		expect(resolveStrict("1")).toBe(true);
		expect(resolveStrict("0")).toBe(false);
		expect(resolveStrict(undefined)).toBe(STRICT_BY_DEFAULT);
		expect(resolveStrict("")).toBe(STRICT_BY_DEFAULT);
	});

	it("is strict by default since T7.7 (all criteria traced, every manual row recorded)", () => {
		expect(STRICT_BY_DEFAULT).toBe(true);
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

describe("formatFindings", () => {
	it("lists unknown ids and open manual rows, one line each, and nothing when clean", () => {
		const findings = { unknown: ["AC-99.1"], unrecorded: ["AC-18.1 on iOS", "AC-18.1 on Android"], failing: [] };

		expect(formatFindings(findings).split("\n")).toEqual([
			"  Unknown ids in test titles: AC-99.1",
			"  Manual rows not recorded: AC-18.1 on iOS, AC-18.1 on Android",
		]);
		expect(formatFindings({ unknown: [], unrecorded: [], failing: ["AC-18.3 on iOS"] })).toBe(
			"  Manual rows failing: AC-18.3 on iOS",
		);
		expect(formatFindings({ unknown: [], unrecorded: [], failing: [] })).toBe("");
	});
});

describe("gateFailure", () => {
	const clean = { uncovered: [], unknown: [], unrecorded: [], failing: [] };

	it("never fails in report mode", () => {
		const findings = { uncovered: ["AC-1.1"], unknown: ["AC-99.1"], unrecorded: ["AC-18.1 on iOS"], failing: ["AC-18.3 on iOS"] };

		expect(gateFailure(findings, false)).toBeNull();
	});

	it("passes in strict mode when nothing is open", () => {
		expect(gateFailure(clean, true)).toBeNull();
	});

	it("fails in strict mode on uncovered ACs", () => {
		expect(gateFailure({ ...clean, uncovered: ["AC-1.1", "AC-2.3"] }, true)).toBe(
			"2 acceptance criteria lack a test or manual record",
		);
	});

	it("fails in strict mode on ids that the PRD does not define", () => {
		expect(gateFailure({ ...clean, unknown: ["AC-99.1"] }, true)).toBe("tests name unknown acceptance criteria: AC-99.1");
	});

	it("fails in strict mode on unrecorded or failing manual device rows, listing every reason", () => {
		const findings = { ...clean, uncovered: ["AC-18.1"], unrecorded: ["AC-18.1 on iOS"], failing: ["AC-18.3 on Android"] };

		expect(gateFailure(findings, true)?.split("; ")).toEqual([
			"1 acceptance criteria lack a test or manual record",
			"manual rows not recorded: AC-18.1 on iOS",
			"manual rows failing: AC-18.3 on Android",
		]);
	});
});

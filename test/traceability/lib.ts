/**
 * Traceability gate (SDD ADR-14; Quality Requirements / Test gates): every PRD
 * acceptance criterion `AC-N.k` (Feature N, bullet k) must be named in a test
 * title or carry a recorded manual result. Test tooling only — never shipped.
 */

/** Number of PRD acceptance criteria (requirements.md, spec 001). */
export const EXPECTED_AC_COUNT = 115;

/**
 * Strict mode when `TRACEABILITY_STRICT` is unset: on since T7.7, when all 115
 * criteria were covered (live AC-17.5, manual AC-18.x recorded and passing).
 * `TRACEABILITY_STRICT=0` still gives the report for a local look.
 */
export const STRICT_BY_DEFAULT = true;

/**
 * Device-only criteria (SDD ADR-14): covered only by recorded rows in
 * `test/manual/results.md`, never by automated test titles.
 */
export const MANUAL_ACS: readonly string[] = ["AC-18.1", "AC-18.3", "AC-18.4"];

const LINE_BREAK = /\r?\n/;
const FEATURE_HEADING = /^#### Feature (\d+):/;
const CRITERION_BULLET = /^ {2}- \[[ xX]\] /;
const SECTION_HEADING = /^#{1,4} /;
const AC_ID = /AC-\d+\.\d+/g;

/** Wraps the index of a masked string literal (see {@link maskLiterals}). */
const MARK = "\u0000";
const QUOTES = new Set(["\"", "'", "`"]);

/**
 * A test-API call (`it`, `test`, `describe`) on masked code, with modifiers
 * such as `.skip`, `.each(table)` (up to two levels of nested parentheses) or a
 * tagged-template table, followed directly by a literal title. Group 1 is the
 * title's literal index. Not preceded by `.`, a word character or `$`, so
 * `re.test(...)` and `suite.it(...)` do not count.
 */
const TITLED_CALL = new RegExp(
	String.raw`(?<![.\w$])(?:it|test|describe)` +
		String.raw`(?:\.\w+(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|${MARK}\d+${MARK})?)*` +
		String.raw`\(\s*${MARK}(\d+)${MARK}`,
	"g",
);

const PASS_RESULT = /^pass\b/i;
const FAIL_RESULT = /^fail\b/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Acceptance-criterion ids in document order. */
export function parseRequirements(markdown: string): string[] {
	const ids: string[] = [];
	let feature: string | null = null;
	let bullet = 0;
	for (const line of markdown.split(LINE_BREAK)) {
		const heading = FEATURE_HEADING.exec(line);
		if (heading) {
			feature = heading[1] ?? null;
			bullet = 0;
		} else if (SECTION_HEADING.test(line)) {
			feature = null;
		} else if (feature !== null && CRITERION_BULLET.test(line)) {
			bullet += 1;
			ids.push(`AC-${feature}.${bullet}`);
		}
	}
	return ids;
}

/**
 * Removes `//` and `/* *\/` comments and replaces each string or template
 * literal by `MARK index MARK`, so code inside strings and comments is never
 * read as a call. Literal contents are kept raw (escapes untouched); a
 * template's `${...}` is treated as literal text, and regex literals are not
 * recognised (a quote inside one would start a string).
 */
export function maskLiterals(source: string): { code: string; literals: string[] } {
	const literals: string[] = [];
	let code = "";
	let i = 0;
	while (i < source.length) {
		const char = source[i] ?? "";
		const pair = source.slice(i, i + 2);
		if (pair === "//") {
			const end = source.indexOf("\n", i);
			i = end === -1 ? source.length : end;
		} else if (pair === "/*") {
			const end = source.indexOf("*/", i + 2);
			i = end === -1 ? source.length : end + 2;
		} else if (QUOTES.has(char)) {
			let j = i + 1;
			while (j < source.length && source[j] !== char) j += source[j] === "\\" ? 2 : 1;
			code += `${MARK}${literals.length}${MARK}`;
			literals.push(source.slice(i + 1, Math.min(j, source.length)));
			i = j + 1;
		} else {
			code += char;
			i += 1;
		}
	}
	return { code, literals };
}

/**
 * Ids named in literal titles passed directly to `it`/`test`/`describe`; ids in
 * comments, test bodies, other calls, strings and titles built from variables
 * do not count.
 */
export function collectFromTests(sources: readonly string[]): Set<string> {
	const ids = new Set<string>();
	for (const source of sources) {
		const { code, literals } = maskLiterals(source);
		for (const call of code.matchAll(TITLED_CALL)) {
			const title = literals[Number(call[1])] ?? "";
			for (const id of title.match(AC_ID) ?? []) ids.add(id);
		}
	}
	return ids;
}

/** One AC of one row in `test/manual/results.md` (cells trimmed, may be empty). */
export interface ManualRow {
	ac: string;
	device: string;
	result: string;
	date: string;
}

/** Every table row of the manual results, recorded or skeleton, one entry per named id. */
export function parseManualRows(markdown: string): ManualRow[] {
	const rows: ManualRow[] = [];
	let columns: { ac: number; device: number; result: number; date: number } | null = null;
	for (const line of markdown.split(LINE_BREAK)) {
		if (!line.trim().startsWith("|")) {
			columns = null;
			continue;
		}
		const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
		if (columns === null) {
			const names = cells.map((cell) => cell.toLowerCase());
			columns = {
				ac: names.indexOf("ac"),
				device: names.indexOf("device"),
				result: names.indexOf("result"),
				date: names.indexOf("date"),
			};
			continue;
		}
		const device = cells[columns.device] ?? "";
		const result = cells[columns.result] ?? "";
		const date = cells[columns.date] ?? "";
		for (const ac of (cells[columns.ac] ?? "").match(AC_ID) ?? []) rows.push({ ac, device, result, date });
	}
	return rows;
}

/** Manual coverage: covered ids plus the device rows that keep an id open. */
export interface ManualEvaluation {
	covered: Set<string>;
	/** `"<id> on <device>"` for rows without a pass/fail result and an ISO date. */
	unrecorded: string[];
	/** `"<id> on <device>"` whose latest dated row is a fail. */
	failing: string[];
}

function isRecorded(row: ManualRow): boolean {
	return (PASS_RESULT.test(row.result) || FAIL_RESULT.test(row.result)) && ISO_DATE.test(row.date);
}

function rowLabel(row: ManualRow): string {
	return `${row.ac} on ${row.device || "(no device)"}`;
}

/**
 * A manual id is covered when it has rows, every row is recorded (pass/fail and
 * ISO date), and each device's latest dated row is a pass. Rows for other ids
 * are ignored.
 */
export function evaluateManual(rows: readonly ManualRow[], manualIds: readonly string[]): ManualEvaluation {
	const covered = new Set<string>();
	const unrecorded: string[] = [];
	const failing: string[] = [];
	for (const id of manualIds) {
		const own = rows.filter((row) => row.ac === id);
		const open = own.filter((row) => !isRecorded(row));
		unrecorded.push(...open.map(rowLabel));
		const latest = new Map<string, ManualRow>();
		for (const row of own.filter(isRecorded)) {
			const seen = latest.get(row.device);
			if (seen === undefined || row.date >= seen.date) latest.set(row.device, row);
		}
		const failed = [...latest.values()].filter((row) => !PASS_RESULT.test(row.result));
		failing.push(...failed.map(rowLabel));
		if (own.length > 0 && open.length === 0 && failed.length === 0) covered.add(id);
	}
	return { covered, unrecorded, failing };
}

/** Automated ids minus the manual ones, plus the manually covered ids. */
export function coveredIds(
	fromTests: ReadonlySet<string>,
	manualCovered: ReadonlySet<string>,
	manualIds: readonly string[],
): Set<string> {
	const manual = new Set(manualIds);
	return new Set([...[...fromTests].filter((id) => !manual.has(id)), ...manualCovered]);
}

function compareIds(a: string, b: string): number {
	return a.localeCompare(b, "en", { numeric: true });
}

/** Ids named in tests that the PRD does not define, in natural order. */
export function unknownIds(fromTests: ReadonlySet<string>, all: readonly string[]): string[] {
	const known = new Set(all);
	return [...fromTests].filter((id) => !known.has(id)).sort(compareIds);
}

/** `TRACEABILITY_STRICT`: `"1"` strict, `"0"` report, anything else the default. */
export function resolveStrict(env: string | undefined): boolean {
	if (env === "1") return true;
	if (env === "0") return false;
	return STRICT_BY_DEFAULT;
}

/** `all` minus `covered`, in the order of `all`. */
export function computeUncovered(all: readonly string[], covered: ReadonlySet<string>): string[] {
	return all.filter((id) => !covered.has(id));
}

function featureOf(id: string): string {
	return id.slice("AC-".length, id.indexOf("."));
}

/** Count summary plus one line per feature that still has uncovered criteria. */
export function formatReport(all: readonly string[], uncovered: readonly string[]): string {
	const lines = [
		`Traceability: ${all.length - uncovered.length}/${all.length} acceptance criteria covered, ${uncovered.length} uncovered`,
	];
	const features = [...new Set(uncovered.map(featureOf))];
	for (const feature of features) {
		const open = uncovered.filter((id) => featureOf(id) === feature);
		const total = all.filter((id) => featureOf(id) === feature).length;
		lines.push(`  Feature ${feature} (${open.length}/${total} uncovered): ${open.join(", ")}`);
	}
	return lines.join("\n");
}

/** Gate inputs besides the uncovered list. */
export interface Findings {
	unknown: readonly string[];
	unrecorded: readonly string[];
	failing: readonly string[];
}

/** Report lines for unknown ids and open manual rows; empty when clean. */
export function formatFindings(findings: Findings): string {
	const lines: string[] = [];
	if (findings.unknown.length > 0) lines.push(`  Unknown ids in test titles: ${findings.unknown.join(", ")}`);
	if (findings.unrecorded.length > 0) lines.push(`  Manual rows not recorded: ${findings.unrecorded.join(", ")}`);
	if (findings.failing.length > 0) lines.push(`  Manual rows failing: ${findings.failing.join(", ")}`);
	return lines.join("\n");
}

/** Failure message in strict mode when anything is open, else null. */
export function gateFailure(findings: Findings & { uncovered: readonly string[] }, strict: boolean): string | null {
	if (!strict) return null;
	const reasons: string[] = [];
	if (findings.uncovered.length > 0) {
		reasons.push(`${findings.uncovered.length} acceptance criteria lack a test or manual record`);
	}
	if (findings.unknown.length > 0) reasons.push(`tests name unknown acceptance criteria: ${findings.unknown.join(", ")}`);
	if (findings.unrecorded.length > 0) reasons.push(`manual rows not recorded: ${findings.unrecorded.join(", ")}`);
	if (findings.failing.length > 0) reasons.push(`manual rows failing: ${findings.failing.join(", ")}`);
	return reasons.length === 0 ? null : reasons.join("; ");
}

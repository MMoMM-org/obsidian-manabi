/**
 * Traceability gate (SDD ADR-14; Quality Requirements / Test gates): every PRD
 * acceptance criterion `AC-N.k` (Feature N, bullet k) must be named in a test
 * title or carry a recorded manual result. Test tooling only — never shipped.
 */

/** Number of PRD acceptance criteria (requirements.md, spec 001). */
export const EXPECTED_AC_COUNT = 113;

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

const RECORDED_RESULT = /^(?:pass|fail)\b/i;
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

/**
 * Ids from `test/manual/results.md` table rows whose Result starts with
 * pass/fail and whose Date is an ISO date; skeleton rows do not count.
 */
export function collectManual(markdown: string): Set<string> {
	const ids = new Set<string>();
	let columns: { ac: number; result: number; date: number } | null = null;
	for (const line of markdown.split(LINE_BREAK)) {
		if (!line.trim().startsWith("|")) {
			columns = null;
			continue;
		}
		const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
		if (columns === null) {
			const names = cells.map((cell) => cell.toLowerCase());
			columns = { ac: names.indexOf("ac"), result: names.indexOf("result"), date: names.indexOf("date") };
			continue;
		}
		const result = cells[columns.result] ?? "";
		const date = cells[columns.date] ?? "";
		if (!RECORDED_RESULT.test(result) || !ISO_DATE.test(date)) continue;
		for (const id of (cells[columns.ac] ?? "").match(AC_ID) ?? []) ids.add(id);
	}
	return ids;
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

/** Failure message in strict mode when something is uncovered, else null. */
export function gateFailure(uncovered: readonly string[], strict: boolean): string | null {
	if (!strict || uncovered.length === 0) return null;
	return `${uncovered.length} acceptance criteria lack a test or manual record`;
}

/**
 * Traceability gate (SDD ADR-14; Quality Requirements / Test gates): every PRD
 * acceptance criterion `AC-N.k` (Feature N, bullet k) must be named in a test
 * title or carry a recorded manual result. Test tooling only — never shipped.
 */

const FEATURE_HEADING = /^#### Feature (\d+):/;
const CRITERION_BULLET = /^ {2}- \[[ x]\] /;
const SECTION_HEADING = /^#{1,4} /;
const AC_ID = /AC-\d+\.\d+/g;

/**
 * A test-API call (`it`, `test`, `describe`, with modifiers such as `.skip` or
 * `.each(table)`) followed by its title literal. Group 2 is the title text.
 */
const TITLED_CALL =
	/\b(?:it|test|describe)(?:\.\w+(?:\([^()]*\))?)*\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;

const RECORDED_RESULT = /^(?:pass|fail)\b/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Acceptance-criterion ids in document order. */
export function parseRequirements(markdown: string): string[] {
	const ids: string[] = [];
	let feature: string | null = null;
	let bullet = 0;
	for (const line of markdown.split("\n")) {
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

/** Ids named in test titles; ids in comments or test bodies do not count. */
export function collectFromTests(sources: readonly string[]): Set<string> {
	const ids = new Set<string>();
	for (const source of sources) {
		for (const call of source.matchAll(TITLED_CALL)) {
			for (const id of (call[2] ?? "").match(AC_ID) ?? []) ids.add(id);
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
	let columns: string[] | null = null;
	for (const line of markdown.split("\n")) {
		if (!line.trim().startsWith("|")) {
			columns = null;
			continue;
		}
		const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
		if (columns === null) {
			columns = cells.map((cell) => cell.toLowerCase());
			continue;
		}
		const cell = (name: string): string => cells[columns?.indexOf(name) ?? -1] ?? "";
		if (!RECORDED_RESULT.test(cell("result")) || !ISO_DATE.test(cell("date"))) continue;
		for (const id of cell("ac").match(AC_ID) ?? []) ids.add(id);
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

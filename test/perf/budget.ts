import { expect } from "vitest";

/**
 * Perf budget check. Timings swing 5-10x on a shared host or a CPU-quota'd
 * container, so a miss is an indicator only: it warns and the test passes.
 * `PERF_STRICT=1` (`npm run test:perf:strict`) turns a miss into a failure.
 */
export function expectBudget(label: string, value: number, limit: number, unit = "ms"): void {
	const ok = value <= limit;
	const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(3));
	console.debug(`perf budget ${label}: ${fmt(value)} ${unit} (limit ${fmt(limit)} ${unit}) ${ok ? "OK" : "MISS"}`);
	if (ok) return;
	if (process.env.PERF_STRICT === "1") {
		expect(value, `${label} over budget of ${limit} ${unit}`).toBeLessThanOrEqual(limit);
		return;
	}
	console.warn(`perf budget missed (indicator only): ${label} ${fmt(value)} ${unit} > ${fmt(limit)} ${unit}`);
}

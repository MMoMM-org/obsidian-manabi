import { afterEach, describe, expect, it, vi } from "vitest";
import { expectBudget } from "../perf/budget";

describe("expectBudget", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.restoreAllMocks();
	});

	it("passes within the limit without warning", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.spyOn(console, "debug").mockImplementation(() => undefined);
		expect(() => expectBudget("fast", 1, 5)).not.toThrow();
		expect(warn).not.toHaveBeenCalled();
	});

	it("warns but does not throw on a miss in non-strict mode", () => {
		vi.stubEnv("PERF_STRICT", "");
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const debug = vi.spyOn(console, "debug").mockImplementation(() => undefined);
		expect(() => expectBudget("slow", 50, 5)).not.toThrow();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("perf budget missed (indicator only)"));
		expect(debug).toHaveBeenCalledWith(expect.stringContaining("MISS"));
	});

	it("throws on a miss when PERF_STRICT=1", () => {
		vi.stubEnv("PERF_STRICT", "1");
		vi.spyOn(console, "debug").mockImplementation(() => undefined);
		expect(() => expectBudget("slow", 50, 5)).toThrow();
	});

	it("does not throw at the limit in strict mode", () => {
		vi.stubEnv("PERF_STRICT", "1");
		vi.spyOn(console, "debug").mockImplementation(() => undefined);
		expect(() => expectBudget("edge", 5, 5)).not.toThrow();
	});
});

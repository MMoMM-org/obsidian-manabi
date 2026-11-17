/**
 * Test-runner config: the pure core is tested in the node environment, so an
 * accidental DOM dependency fails fast (SDD ADR-14).
 */

import { describe, expect, it } from "vitest";

describe("core test environment", () => {
	it("runs without a DOM", () => {
		expect(typeof window).toBe("undefined");
		expect(typeof document).toBe("undefined");
	});
});

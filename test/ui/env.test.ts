/**
 * Test-runner config: UI code is tested in jsdom (SDD ADR-14).
 */

import { describe, expect, it } from "vitest";

describe("ui test environment", () => {
	it("provides a DOM", () => {
		const el = document.createElement("div");
		document.body.appendChild(el);
		expect(document.body.contains(el)).toBe(true);
	});
});

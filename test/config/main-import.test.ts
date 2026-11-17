/**
 * Test-runner config: the whole src tree resolves under vitest, which does not
 * honour tsconfig `baseUrl` — src imports must be relative.
 */

import { describe, expect, it } from "vitest";

describe("src/main.ts", () => {
	it("resolves under vitest and default-exports the plugin class", async () => {
		const mod = await import("../../src/main");
		expect(typeof mod.default).toBe("function");
		expect(mod.default.prototype).toHaveProperty("onload");
	});
});

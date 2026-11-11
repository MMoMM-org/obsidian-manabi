/** TemplateStatusCache: loads once, refreshes the tab, drops a load that finishes after invalidate(). */

import { describe, expect, it } from "vitest";
import type { TemplateStatus } from "../../../src/core/types";
import type { SettingsContext } from "../../../src/ui/settings/context";
import { TemplateStatusCache } from "../../../src/ui/settings/definitions/templates";

function row(path: string): TemplateStatus {
	return { id: "vocab", path, status: "default", newerAvailable: false };
}

/** A status port whose calls the test resolves one by one. */
function setup() {
	const pending: Array<(rows: TemplateStatus[]) => void> = [];
	let refreshes = 0;
	const ctx = {
		deps: { templates: { status: () => new Promise<TemplateStatus[]>((resolve) => pending.push(resolve)) } },
		refresh: () => refreshes++,
	} as unknown as SettingsContext;
	const cache = new TemplateStatusCache(() => ctx);
	const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
	return { cache, pending, settle, refreshes: () => refreshes };
}

describe("TemplateStatusCache", () => {
	it("loads once and refreshes the tab when the rows arrive", async () => {
		const s = setup();
		s.cache.ensure();
		s.cache.ensure();
		expect(s.pending).toHaveLength(1);

		s.pending[0]?.([row("A/vocab.md")]);
		await s.settle();

		expect(s.cache.get("vocab")?.path).toBe("A/vocab.md");
		expect(s.refreshes()).toBe(1);
	});

	it("drops a load that finishes after invalidate and keeps the newer one", async () => {
		const s = setup();
		s.cache.ensure();
		s.cache.invalidate();
		s.cache.ensure();
		expect(s.pending).toHaveLength(2);

		s.pending[1]?.([row("New/vocab.md")]);
		await s.settle();
		s.pending[0]?.([row("Old/vocab.md")]);
		await s.settle();

		expect(s.cache.get("vocab")?.path).toBe("New/vocab.md");
		expect(s.refreshes()).toBe(1);
	});

	it("does not keep a stale result when nothing is loading any more", async () => {
		const s = setup();
		s.cache.ensure();
		s.cache.invalidate();

		s.pending[0]?.([row("Old/vocab.md")]);
		await s.settle();

		expect(s.cache.all()).toBeNull();
		expect(s.refreshes()).toBe(0);
	});
});

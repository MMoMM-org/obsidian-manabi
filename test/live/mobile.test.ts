/**
 * Live: the form on the emulated phone layout (plan T7.3, research §6.3
 * "`emulateMobile(true)` form layout"; secondary coverage of PRD AC-18.3 —
 * the on-screen keyboard is not emulated, so the device rows in
 * test/manual/results.md stay the record for it). Viewport 390 × 844, like
 * a current iPhone.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Driver, emulatePhone } from "./driver";
import { dataFile } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { FLOATING_NAV, floatingNavOverlapSnippet, formBoxesSnippet, type Box, type NavOverlap } from "./page";

const MIN_TARGET_PX = 44;

describe.skipIf(!liveAvailable)(`live form on the emulated phone layout (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;

	beforeAll(async () => {
		session = await launchObsidian(await buildVault(dataFile()));
		ui = new Driver(session);
		await emulatePhone(ui);
		await ui.indexReady();
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("AC-18.3: optional fields are collapsed, Create and Cancel are on screen and every touch target is at least 44 px", async () => {
		await ui.command("manabi:new-vocab");
		const form = await ui.untilForm((f) => "title" in f.fields, "the New vocab form");
		expect(form.moreOpen, "the More section starts collapsed").toBe(false);
		expect(form.actions).toEqual(["Cancel", "Create"]);

		const viewport = await ui.eval<{ width: number; height: number; phone: boolean }>(
			`({ width: window.innerWidth, height: window.innerHeight, phone: document.body.classList.contains("is-phone") })`,
		);
		const actions = await ui.eval<Box[]>(formBoxesSnippet(".mnb-form-actions button"));
		expect(actions, "two action buttons").toHaveLength(2);
		for (const box of actions) {
			expect(box.y + box.height, `action button inside the ${viewport.height} px viewport: ${JSON.stringify(box)}`).toBeLessThanOrEqual(viewport.height);
			expect(box.y, "action button not above the viewport").toBeGreaterThanOrEqual(0);
		}

		// Obsidian's mobile bottom navbar (floating by default, above the emulated 34 px safe area) must not cover Cancel / Create.
		const nav = await ui.eval<NavOverlap>(floatingNavOverlapSnippet());
		console.debug(`[live] floating nav ${FLOATING_NAV}: ${JSON.stringify(nav)}`);
		expect(nav.overlapping, `action buttons covered by the floating navigation bar ${JSON.stringify(nav.nav)}`).toEqual([]);

		const targets = await ui.eval<Box[]>(formBoxesSnippet(".mnb-target"));
		const small = targets.filter((b) => b.height < MIN_TARGET_PX);
		console.debug(`[live] phone layout ${viewport.width}×${viewport.height} (is-phone ${viewport.phone}): ${targets.length} targets, ${small.length} below ${MIN_TARGET_PX} px`);
		expect(small, `targets below ${MIN_TARGET_PX} px`).toEqual([]);
	});
});

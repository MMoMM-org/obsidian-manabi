/**
 * Live: first run (plan T7.3, research §6.3 "Fresh vault: setup dialog once,
 * no writes before action"; PRD AC-1.1, AC-1.2, AC-1.3, AC-1.7). A fresh
 * vault without notes shows "Set up Manabi" once and writes nothing to the
 * vault; only data.json records the offer. A vault with notes gets one notice.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listVault } from "./disk";
import { Driver } from "./driver";
import { DATA_JSON } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";

const SETUP_TITLE = "Set up Manabi";
const SETUP_BUTTONS = ["Not now", "Choose folder names first", "Initialize"];
const NOTICE_TEXT = "Manabi can set up folders and templates in this vault.";

async function storedInitState(vault: string): Promise<string | null> {
	const text = await readFile(path.join(vault, ...DATA_JSON.split("/")), "utf8").catch(() => null);
	return text === null ? null : ((JSON.parse(text) as { initState?: string }).initState ?? null);
}

describe.skipIf(!liveAvailable)(`live first run in an empty vault (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({}));
		ui = new Driver(session);
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("AC-1.1: shows the Set up Manabi dialog with Initialize / Choose folder names first / Not now", async () => {
		const modal = await ui.untilModal(SETUP_TITLE);
		expect(modal.buttons).toEqual(SETUP_BUTTONS);
		expect(modal.text).toContain("nothing is written before you confirm");
	});

	it("AC-1.7: writes no file or folder to the vault while the dialog is open; only data.json records the offer", async () => {
		expect(await listVault(session.vaultPath)).toEqual([]);
		expect(await storedInitState(session.vaultPath)).toBe("dismissed");
	});

	it("AC-1.3: Not now closes the dialog; after a plugin reload neither dialog nor notice appears, and the command stays available", async () => {
		await ui.click("modal", "Not now");
		await ui.until(() => ui.modals(), (m) => m.length === 0, "the dialog to close");
		await ui.reloadPlugin();
		await new Promise((r) => setTimeout(r, 1_500));
		expect((await ui.modals()).map((m) => m.title)).toEqual([]);
		expect((await ui.notices()).filter((n) => n.includes(NOTICE_TEXT))).toEqual([]);
		expect(await ui.eval<boolean>(`"manabi:initialize-vault" in app.commands.commands`)).toBe(true);
		expect(await listVault(session.vaultPath)).toEqual([]);
	});
});

describe.skipIf(!liveAvailable)(`live first run in a vault with notes (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	const NOTE = "Diary.md";

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ [NOTE]: "# Diary\n" }));
		ui = new Driver(session);
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("AC-1.2: offers initialisation in one notice and opens no dialog; nothing is written", async () => {
		const notices = await ui.until(() => ui.notices(), (n) => n.some((t) => t.includes(NOTICE_TEXT)), "the first-run notice");
		expect(notices.filter((t) => t.includes(NOTICE_TEXT))).toHaveLength(1);
		expect((await ui.modals()).map((m) => m.title)).not.toContain(SETUP_TITLE);
		expect(await listVault(session.vaultPath)).toEqual([{ path: NOTE, type: "file" }]);
		expect(await storedInitState(session.vaultPath)).toBe("dismissed");
	});
});

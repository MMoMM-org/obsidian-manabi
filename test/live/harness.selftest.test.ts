/**
 * Live harness self-test (SDD ADR-14, plan T7.2): real Obsidian on a fixture
 * vault with the built plugin, a Manabi command run through
 * `app.commands.executeCommandById` over CDP, results read from disk, and
 * cleanup of the temp vault and profile. Skips where Obsidian is not
 * installed (container, CI); see docs/live-testing.md.
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { waitFor } from "./wait";

const SIDE_PANEL = "manabi-side-panel";
const NOTE = "Notes/こんにちは.md";

describe.skipIf(!liveAvailable)(`live harness self-test (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ [NOTE]: "# こんにちは\n" }));
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("opens the fixture vault with Manabi loaded and its commands registered", async () => {
		console.debug(`[live] self-test on Obsidian ${session.appVersion}`);
		expect(await session.cdp.evaluate<boolean>(`app.vault.getFileByPath(${JSON.stringify(NOTE)}) !== null`)).toBe(true);
		const ids = await session.cdp.evaluate<string[]>(`Object.keys(app.commands.commands).filter((id) => id.startsWith("manabi:"))`);
		expect(ids).toContain("manabi:open-side-panel");
		expect(ids).toContain("manabi:new-vocab");
	});

	it("runs a Manabi command by id and the resulting layout reaches disk", async () => {
		const ran = await session.cdp.evaluate<boolean>(`app.commands.executeCommandById("manabi:open-side-panel")`);
		expect(ran).toBe(true);
		await waitFor(() => session.cdp.evaluate<boolean>(`app.workspace.getLeavesOfType(${JSON.stringify(SIDE_PANEL)}).length > 0`), {
			timeoutMs: 10_000,
			what: "the side panel leaf",
		});

		await session.cdp.evaluate(`app.workspace.requestSaveLayout.run()`);
		const workspaceFile = path.join(session.vaultPath, ".obsidian", "workspace.json");
		const saved = await waitFor(
			async () => {
				const text = await readFile(workspaceFile, "utf8").catch(() => "");
				return text.includes(SIDE_PANEL) ? text : null;
			},
			{ timeoutMs: 10_000, what: `${SIDE_PANEL} in .obsidian/workspace.json` },
		);
		expect(saved).toContain(SIDE_PANEL);
	});

	it("writes through the vault API and the file is on disk", async () => {
		const content = "written over CDP — 日本語\n";
		// vault.create does not create parent folders (ENOENT on the host run, 2026-11-12).
		await session.cdp.evaluate(`(async () => {
			if (app.vault.getFolderByPath("Live") === null) await app.vault.createFolder("Live");
			await app.vault.create("Live/selftest.md", ${JSON.stringify(content)});
			return true;
		})()`);
		expect(await readFile(path.join(session.vaultPath, "Live", "selftest.md"), "utf8")).toBe(content);
	});

	it("rejects an evaluation that throws in the page", async () => {
		await expect(session.cdp.evaluate(`(() => { throw new Error("live boom"); })()`)).rejects.toThrow(/live boom/);
	});

	it("close() quits Obsidian and removes the temp vault and profile", async () => {
		const { vaultPath, profileDir } = session;
		await session.close();
		expect(existsSync(vaultPath)).toBe(false);
		expect(existsSync(profileDir)).toBe(false);
		await expect(session.close()).resolves.toBeUndefined();
	}, 30_000);
});

/**
 * Live: vault initialisation (plan T7.3, research §6.3 "init on empty vault,
 * report, idempotent re-run"; PRD AC-1.4, AC-1.5, AC-1.6). Default Japanese
 * folder names; one custom template already exists and must be kept as is.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HOME_NOTE_NAME } from "../../src/core/init";
import { KIND_IDS } from "../../src/core/schema";
import { DEFAULT_FOLDERS } from "../../src/core/settings";
import { diffSnapshots, isEmptyDiff, listVault, snapshotVault, type VaultSnapshot } from "./disk";
import { Driver } from "./driver";
import { DATA_JSON, dataFile } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";

const PREVIEW = "Initialize vault: preview";
const TEMPLATES = DEFAULT_FOLDERS.templates;
const CUSTOM_TEMPLATE = `${TEMPLATES}/vocab.md`;
const CUSTOM_TEXT = "---\ntags: []\n---\n# {{title}}\n\nMy own vocab layout.\n";
const TEMPLATE_FILES = [...KIND_IDS, "home"].map((id) => `${TEMPLATES}/${id}.md`);
const ROLE_FOLDERS = Object.values(DEFAULT_FOLDERS).filter((f) => f !== "");

const nfcPaths = (entries: Array<{ path: string }>) => new Set(entries.map((e) => e.path.normalize("NFC")));

describe.skipIf(!liveAvailable)(`live vault initialisation (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	let afterFirstRun: VaultSnapshot;

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile({ initState: "dismissed", folders: "default" }), [CUSTOM_TEMPLATE]: CUSTOM_TEXT }));
		ui = new Driver(session);
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("AC-1.4: the preview lists what will be created and kept before anything is written, with Back / Cancel / Create", async () => {
		const before = await snapshotVault(session.vaultPath);
		await ui.command("manabi:initialize-vault");
		const preview = await ui.untilModal(PREVIEW);

		for (const folder of ROLE_FOLDERS) expect(preview.text, `preview names ${folder}`).toContain(folder);
		expect(preview.text).toContain(`${CUSTOM_TEMPLATE} (exists)`);
		expect(preview.text).toContain(`${HOME_NOTE_NAME} (home)`);
		expect(preview.buttons.slice(0, 2)).toEqual(["Back", "Cancel"]);
		expect(preview.buttons[2]).toMatch(/^Create \d+ items$/);
		expect(isEmptyDiff(diffSnapshots(before, await snapshotVault(session.vaultPath))), "nothing written by the preview").toBe(true);
	});

	it("AC-1.5: Create makes the missing folders, templates and home note, keeps the existing template unchanged and reports the counts", async () => {
		const preview = await ui.untilModal(PREVIEW);
		const create = preview.buttons.find((b) => /^Create \d+ items$/.test(b)) ?? "Create";
		const planned = Number(/\d+/.exec(create)?.[0] ?? "0");
		await ui.click("modal", create);
		const report = await ui.untilModal("Manabi is set up");

		expect(report.text).toMatch(new RegExp(`${planned}\\s*created`));
		// The custom template and the folders above it exist already.
		expect(Number(/(\d+)\s*kept/.exec(report.text)?.[1] ?? "0"), report.text).toBeGreaterThanOrEqual(1);
		expect(report.text).toMatch(/0\s*conflicts/);
		expect(report.buttons).toEqual(["Open home", "Create your first vocab"]);

		const onDisk = nfcPaths(await listVault(session.vaultPath));
		for (const folder of ROLE_FOLDERS) for (const prefix of folder.split("/").map((_, i, all) => all.slice(0, i + 1).join("/"))) expect(onDisk, `${prefix} on disk`).toContain(prefix);
		for (const file of TEMPLATE_FILES) expect(onDisk, `${file} on disk`).toContain(file);
		expect(onDisk).toContain(HOME_NOTE_NAME);
		expect(await ui.readDisk(CUSTOM_TEMPLATE)).toBe(CUSTOM_TEXT);
		const data = JSON.parse(await readFile(path.join(session.vaultPath, ...DATA_JSON.split("/")), "utf8")) as { initState: string };
		expect(data.initState).toBe("done");
		afterFirstRun = await snapshotVault(session.vaultPath);
	});

	it("AC-1.6: a second run says there is nothing to do and changes no file", async () => {
		await ui.closeAll();
		await ui.command("manabi:initialize-vault");
		const preview = await ui.untilModal(PREVIEW);
		expect(preview.text).toContain("Everything already exists");
		expect(preview.buttons).toEqual(["Back", "Cancel", "Finish"]);
		await ui.click("modal", "Finish");
		const report = await ui.untilModal("Nothing to do");
		expect(report.text).toContain("Nothing was created and no file was changed.");
		expect(diffSnapshots(afterFirstRun, await snapshotVault(session.vaultPath))).toEqual({ added: [], removed: [], changed: [] });
	});
});

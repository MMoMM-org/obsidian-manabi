/**
 * Live: folder rename from the folder setting with links updated (plan T7.3,
 * research §6.3 "folder rename with link update"; PRD AC-20.1). Settings →
 * Folders → Vocab → "Change folder" with "Rename existing folder too" moves
 * the folder through Obsidian's file manager, which rewrites the links
 * (vault set to update links and to write absolute paths, so the result is exact).
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { listVault } from "./disk";
import { Driver } from "./driver";
import { DATA_JSON, dataFile, vocabNote } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { clickSettingRowSnippet, typeInModalSnippet, type SettingRowClick } from "./page";

const NEW_FOLDER = "Words/Vocab";
const [WORD_PATH, WORD_TEXT] = vocabNote({ title: "学生", reading: "がくせい", meaning: "student" });
const LINKS = "Notes/Links.md";
const LINKS_TEXT = "See [[Vocab/学生]] and [[Vocab/学生|the student]].\n";

describe.skipIf(!liveAvailable)(`live folder rename with link update (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	/** The second test only means something after the move. */
	let moved = false;

	beforeAll(async () => {
		session = await launchObsidian(
			await buildVault({ ...dataFile(), ".obsidian/app.json": JSON.stringify({ alwaysUpdateLinks: true, newLinkFormat: "absolute" }), [WORD_PATH]: WORD_TEXT, [LINKS]: LINKS_TEXT }),
		);
		ui = new Driver(session);
		await ui.indexReady();
	}, 120_000);

	afterEach(async () => {
		await ui?.closeAll();
	});

	afterAll(async () => {
		await session?.close();
	});

	it("AC-20.1: changing the vocab folder offers the rename; accepting moves the folder and updates the links", async () => {
		await ui.openSettings("manabi");
		// Folders → Vocab: the Linking page's target order has a "Vocab" row too.
		const clicked = await ui.until(() => ui.eval<SettingRowClick>(clickSettingRowSnippet("Vocab", "Folders")), (r) => r.clicked, 'the "Vocab" row of the Folders group in Manabi\'s settings');
		console.log(`[live] rename: clicked ${JSON.stringify(clicked)}`);
		await ui.untilModal("Change folder");
		expect(await ui.eval<boolean>(typeInModalSnippet("input[type=text]", NEW_FOLDER))).toBe(true);
		const dialog = await ui.until(() => ui.modals(), (m) => m.at(-1)?.text.includes(`Moves “Vocab” to “${NEW_FOLDER}”`) === true, "the rename offer");
		expect(dialog.at(-1)?.text).toContain("Rename existing folder too");
		await ui.click("modal", "Save");

		await ui.until(async () => (await listVault(session.vaultPath)).map((e) => e.path), (p) => p.includes(`${NEW_FOLDER}/学生.md`) && !p.includes("Vocab"), `${NEW_FOLDER}/学生.md on disk, Vocab gone`);
		const links = await ui.until(() => ui.readDisk(LINKS), (t) => t.includes(NEW_FOLDER), "the links rewritten");
		expect(links).toBe(`See [[${NEW_FOLDER}/学生]] and [[${NEW_FOLDER}/学生|the student]].\n`);
		// The settings save may land after the move: poll data.json (bounded) before asserting.
		const readVocabFolder = async (): Promise<string> => (JSON.parse(await readFile(path.join(session.vaultPath, ...DATA_JSON.split("/")), "utf8")) as { settings: { folders: { vocab: string } } }).settings.folders.vocab;
		const vocab = await ui.until(readVocabFolder, (v) => v === NEW_FOLDER, `data.json folders.vocab = ${NEW_FOLDER}`).catch(() => readVocabFolder());
		expect(vocab).toBe(NEW_FOLDER);
		moved = true;
	});

	it("AC-20.1: the moved note keeps its content", async (ctx) => {
		if (!moved) ctx.skip("the folder was not moved (see the test before)");
		expect(await ui.readDisk(`${NEW_FOLDER}/学生.md`)).toBe(WORD_TEXT);
	});
});

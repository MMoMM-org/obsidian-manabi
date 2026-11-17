/**
 * Live: Japanese folder names in decomposed form (plan T7.3, research §6.3
 * "NFD folder on disk found by NFC setting"; PRD AC-18.5). The default vocab
 * folder is written to disk NFD-spelled (as older macOS tools do) while the
 * setting holds the NFC name: Manabi finds the folder and its notes and
 * never creates an NFC twin next to it. NFD names are generated at run time.
 */

import { readdir } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_FOLDERS } from "../../src/core/settings";
import { Driver } from "./driver";
import { dataFile, nfd, vocabNote } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { lit } from "./page";

const VOCAB = DEFAULT_FOLDERS.vocab;
const [WORD_PATH, WORD_TEXT] = vocabNote({ title: "学校", reading: "がっこう", meaning: "school", folder: VOCAB });

describe.skipIf(!liveAvailable)(`live NFD folder names (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile({ initState: "dismissed", folders: "default" }), [nfd(WORD_PATH)]: WORD_TEXT }));
		ui = new Driver(session);
		await ui.indexReady();
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("AC-18.5: the NFC vocab setting finds the NFD folder and indexes its note", async () => {
		const found = await ui.eval<{ folder: string | null; titles: string[] }>(`(() => {
			const s = app.plugins.plugins.manabi.services;
			const folder = s.folders.findFolder(${lit(VOCAB)});
			return { folder: folder ? folder.path : null, titles: s.index.byKind("vocab").map((n) => n.title) };
		})()`);
		expect(found.folder, "folder found through the NFC setting").not.toBeNull();
		expect(found.folder?.normalize("NFC")).toBe(VOCAB);
		expect(found.titles).toContain("学校");
	});

	it("AC-18.5: initialisation keeps the NFD folder and creates no NFC twin next to it", async () => {
		await ui.command("manabi:initialize-vault");
		const preview = await ui.untilModal("Initialize vault: preview");
		const vocabRow = preview.text.normalize("NFC").includes(`${VOCAB}/ (exists)`);
		expect(vocabRow, `preview keeps ${VOCAB}: ${preview.text}`).toBe(true);
		const create = preview.buttons.find((b) => /^Create \d+ items?$/.test(b));
		if (create === undefined) throw new Error(`no Create button: ${preview.buttons.join(" | ")}`);
		await ui.click("modal", create);
		await ui.untilModal(/^Manabi is (partly )?set up$/);

		const parent = path.join(session.vaultPath, ...VOCAB.split("/").slice(0, -1));
		const leaf = VOCAB.split("/").at(-1) ?? "";
		const twins = (await readdir(parent)).filter((name) => name.normalize("NFC") === leaf);
		expect(twins, `entries named ${leaf} in ${parent}`).toHaveLength(1);
	});
});

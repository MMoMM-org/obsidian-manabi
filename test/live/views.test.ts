/**
 * Live: views inside notes refresh after another note changes (plan T7.3,
 * research §6.3 "view refresh after another note changes"; PRD AC-13.1). A
 * `manabi-verbs` block lists the godan verbs; a verb created and a meaning
 * edited elsewhere show up without reopening the note, in Reading view and
 * Live Preview.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Driver } from "./driver";
import { dataFile, note, vocabNote } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { lit } from "./page";

const VERBS = "Notes/Verbs.md";
const [KAKU_PATH, KAKU_TEXT] = vocabNote({ title: "書く", type: "verb", reading: "かく", meaning: "to write", props: { verb_class: "godan" } });
const [YOMU_PATH, YOMU_TEXT] = vocabNote({ title: "読む", type: "verb", reading: "よむ", meaning: "to read", props: { verb_class: "godan" } });
const BLOCK = ".workspace-leaf.mod-active .block-language-manabi-verbs";

describe.skipIf(!liveAvailable)(`live view refresh (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;

	const blockText = () => ui.eval<string>(`[...document.querySelectorAll(${lit(BLOCK)})].map((b) => b.textContent).join(" | ")`);

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile(), [KAKU_PATH]: KAKU_TEXT, [VERBS]: note({}, "# Verbs\n\n```manabi-verbs\ngodan\n```\n") }));
		ui = new Driver(session);
		await ui.indexReady();
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("AC-13.1: the verbs view lists a verb created in another note without reopening (Reading view)", async () => {
		await ui.open(VERBS, "preview");
		await ui.until(blockText, (t) => t.includes("書く"), "書く in the verbs view");
		await ui.eval(`app.vault.create(${lit(YOMU_PATH)}, ${lit(YOMU_TEXT)}).then(() => true)`);
		const text = await ui.until(blockText, (t) => t.includes("読む"), "読む in the open verbs view");
		expect(text).toContain("書く");
	});

	it("AC-13.1: a meaning edited in another note updates the open view (Live Preview)", async () => {
		await ui.open(VERBS, "live");
		await ui.until(blockText, (t) => t.includes("読む") && t.includes("to write"), "both verbs in the Live Preview view");
		await ui.eval(`app.fileManager.processFrontMatter(app.vault.getFileByPath(${lit(KAKU_PATH)}), (fm) => { fm.meaning_en = "to write down"; fm.description = "to write down"; }).then(() => true)`);
		await ui.until(blockText, (t) => t.includes("to write down"), "the edited meaning in the open view");
	});
});

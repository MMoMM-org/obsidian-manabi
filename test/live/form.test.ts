/**
 * Live: the creation and edit forms in real Obsidian (plan T7.3, research
 * §6.3: vocab with kanji through the real form, "Create anyway" suffix, form
 * tab survives opening other notes, edit conflict via external write, IME
 * via CDP `Input.imeSetComposition` + Enter does not submit).
 * PRD AC-2.1, AC-2.2, AC-2.6, AC-3.6, AC-3.7, AC-10.7, AC-11.6, AC-18.1, AC-18.2.
 */

import { stringify } from "yaml";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listVault, parseNote, tagsOf } from "./disk";
import { Driver, ENTER, MOD, MODIFIER } from "./driver";
import { LIVE_FOLDERS, dataFile, note } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { endCompositionSnippet, inputEventsSnippet, modKeydownSnippet, recordInputEventsSnippet, type InputEventSeen } from "./page";

const OTHER = "Notes/Other.md";
const WORD = "食べる";
const WORD_PATH = `${LIVE_FOLDERS.vocab}/${WORD}.md`;
const KANJI_PATH = `${LIVE_FOLDERS.kanji}/食.md`;
const FORM_LEAVES = `app.workspace.getLeavesOfType("manabi-form").length`;

describe.skipIf(!liveAvailable)(`live forms (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;

	const vocabFiles = async (): Promise<string[]> =>
		(await listVault(session.vaultPath)).filter((e) => e.type === "file" && e.path.startsWith(`${LIVE_FOLDERS.vocab}/`)).map((e) => e.path);

	const openVocabForm = async (): Promise<void> => {
		await ui.command("manabi:new-vocab");
		await ui.untilForm((f) => f.heading.startsWith("New vocab") && "title" in f.fields, "the New vocab form");
	};

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile({ lastVocabType: "noun" }), [OTHER]: note({}, "# Other\n\nSome other note.\n") }));
		ui = new Driver(session);
		await ui.indexReady();
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	describe("vocab with kanji through the real form", () => {
		it("AC-2.1: the vocab form opens as one form in a main-area tab with the title focused", async () => {
			await openVocabForm();
			const form = await ui.untilForm((f) => f.focused === "title", "focus in the title field");
			expect(form.fields["type"]?.value).toBe("noun");
			expect(form.actions).toEqual(["Cancel", "Create"]);
			expect(await ui.eval<string>(`app.workspace.getLeavesOfType("manabi-form")[0].getRoot() === app.workspace.rootSplit ? "main" : "side"`)).toBe("main");
		});

		it("AC-3.6: a kanji title asks for the reading and offers one unchecked kanji note toggle per kanji without a note", async () => {
			await ui.setField("type", "verb");
			await ui.setField("title", WORD);
			const form = await ui.untilForm((f) => f.fields["reading"]?.visible === true && f.kanji.length > 0, "the reading field and the kanji toggles");
			expect(form.kanji).toEqual([{ label: "Create kanji note 食", checked: false }]);
			await ui.setField("reading", "たべる");
			await ui.untilForm((f) => f.fields["romaji"]?.value === "taberu", "romaji derived from the reading");
		});

		it("AC-2.2: the form tab stays open with its input while another note is opened and read", async () => {
			await ui.eval(`app.workspace.openLinkText("Notes/Other", "", false)`);
			await ui.until(() => ui.activeFile(), (p) => p === OTHER, "Other.md to become the active note");
			expect(await ui.eval<number>(FORM_LEAVES)).toBe(1);
			await ui.eval(`(() => { const leaf = app.workspace.getLeavesOfType("manabi-form")[0]; app.workspace.setActiveLeaf(leaf, { focus: true }); return true; })()`);
			const form = await ui.form();
			expect(form.fields["title"]?.value).toBe(WORD);
			expect(form.fields["reading"]?.value).toBe("たべる");
			expect(form.fields["type"]?.value).toBe("verb");
		});

		it("AC-3.7 AC-10.7: Create writes the vocab note with schema tags, linker-include, reading and romaji, plus the ticked kanji note", async () => {
			await ui.setCheck("Create kanji note 食", true);
			await ui.click("form", "Create");
			const vocab = parseNote(await ui.untilDisk(WORD_PATH));
			expect(tagsOf(vocab)).toEqual(expect.arrayContaining(["manabi/vocab/verb", "linker-include"]));
			expect(vocab.frontmatter).toMatchObject({ reading: "たべる", romaji: "taberu" });
			expect(vocab.frontmatter["aliases"]).toEqual(expect.arrayContaining(["たべる"]));

			const kanji = parseNote(await ui.untilDisk(KANJI_PATH));
			expect(tagsOf(kanji)).toEqual(expect.arrayContaining(["manabi/kanji", "linker-include"]));
			await ui.untilTrue(`${FORM_LEAVES} === 0`, "the form tab to close after Create");
		});
	});

	describe("duplicates", () => {
		it("AC-2.6: an existing title offers Open existing and Create anyway; Create anyway adds a note with a numbered suffix", async () => {
			await ui.untilTrue(`app.plugins.plugins.manabi.services.index.findByName(${JSON.stringify(WORD)}, ["vocab"]).length > 0`, "the new note in the index");
			const before = await vocabFiles();
			await openVocabForm();
			await ui.setField("title", WORD);
			await ui.setField("reading", "たべる");
			const form = await ui.untilForm((f) => f.banners.some((b) => b.buttons.includes("Create anyway")), "the duplicate banner");
			expect(form.banners.find((b) => b.buttons.includes("Create anyway"))?.buttons).toEqual(["Open existing", "Create anyway"]);
			await ui.click("form", "Create anyway");
			const added = await ui.until(async () => (await vocabFiles()).filter((p) => !before.includes(p)), (a) => a.length === 1, "one new vocab file");
			expect(added[0]).toMatch(new RegExp(`^${LIVE_FOLDERS.vocab}/${WORD}.*\\d.*\\.md$`));
		});
	});

	describe("edit conflict via an external write", () => {
		it("AC-11.6: a field changed on disk after the edit form opened shows Reload / Overwrite; Overwrite saves the form's value", async () => {
			await ui.closeAll();
			await ui.open(WORD_PATH, "live");
			await ui.command("manabi:edit-vocab");
			await ui.untilForm((f) => f.heading.startsWith("Edit vocab") && "meaning_en" in f.fields, "the Edit vocab form");
			await ui.setField("meaning_en", "to eat");

			const disk = parseNote(await ui.readDisk(WORD_PATH));
			await ui.writeDisk(WORD_PATH, `---\n${stringify({ ...disk.frontmatter, meaning_en: "to devour" })}---\n${disk.body}`);
			await ui.untilTrue(
				`app.metadataCache.getFileCache(app.vault.getFileByPath(${JSON.stringify(WORD_PATH)}))?.frontmatter?.meaning_en === "to devour"`,
				"Obsidian to see the external write",
			);

			await ui.eval(`(() => { const leaf = app.workspace.getLeavesOfType("manabi-form")[0]; app.workspace.setActiveLeaf(leaf, { focus: true }); return true; })()`);
			await ui.click("form", "Save");
			const form = await ui.untilForm((f) => f.banners.some((b) => b.text.includes("changed in the note since this form opened")), "the conflict banner");
			expect(form.banners.find((b) => b.text.includes("changed in the note"))?.buttons).toEqual(["Reload", "Overwrite"]);
			expect(parseNote(await ui.readDisk(WORD_PATH)).frontmatter["meaning_en"]).toBe("to devour");

			await ui.click("form", "Overwrite");
			await ui.until(async () => parseNote(await ui.readDisk(WORD_PATH)).frontmatter["meaning_en"], (v) => v === "to eat", "the form's meaning on disk after Overwrite");
		});
	});

	describe("IME composition", () => {
		beforeEach(async () => {
			await ui.closeAll();
		});

		it("AC-18.1: Enter and Mod+Enter while composing neither submit nor move focus; AC-18.2: Mod+Enter submits once committed", async () => {
			const before = await vocabFiles();
			await openVocabForm();
			await ui.untilForm((f) => f.focused === "title", "focus in the title field");
			expect(await ui.eval<boolean>(recordInputEventsSnippet("title")), "event log on the title input").toBe(true);
			const events = () => ui.eval<InputEventSeen[]>(inputEventsSnippet());
			const mac = MOD === MODIFIER.meta;
			const proof = { modEnter: "CDP", compositionend: "real" };
			/**
			 * Mod+Enter while composing, over CDP and then dispatched on the field as
			 * an IME key (isComposing, keyCode 229): on macOS CDP cannot deliver
			 * Cmd+Enter (the app menu keeps it), so only the dispatched one is sure
			 * to reach Obsidian's keymap and the form's guard.
			 */
			const modEnterComposing = async (): Promise<void> => {
				await ui.cdp.pressKey({ ...ENTER, modifiers: MOD });
				await ui.eval<boolean>(modKeydownSnippet("Enter", mac, true));
			};
			/**
			 * Mod+Enter after the commit over CDP; when no note appears within
			 * 1 s, the same keydown is dispatched on the field. A note from a late
			 * CDP keydown on top would be a second file, which the test catches.
			 */
			const modEnterCommitted = async (): Promise<void> => {
				await ui.cdp.pressKey({ ...ENTER, modifiers: MOD });
				const viaCdp = await ui.until(() => vocabFiles(), (f) => f.includes(`${LIVE_FOLDERS.vocab}/のむ.md`), "a note from Mod+Enter over CDP", 1_000).then(() => true, () => false);
				if (viaCdp) return;
				proof.modEnter = "synthetic";
				await ui.eval<boolean>(modKeydownSnippet("Enter", mac));
			};

			await ui.cdp.imeSetComposition("のむ");
			await ui.untilForm((f) => f.fields["title"]?.value === "のむ", "the composition in the title field");
			// Mod+Enter first: a plain Enter commits the composition in Chromium.
			await modEnterComposing();
			await ui.cdp.pressKey(ENTER);
			await new Promise((r) => setTimeout(r, 500));
			const composing = await ui.form();
			const seen = JSON.stringify(await events());
			expect(composing.open, `the form is still open; events ${seen}`).toBe(true);
			expect(composing.focused, `focus stays in the title; events ${seen}`).toBe("title");
			expect(await vocabFiles(), `no note created while composing; events ${seen}`).toEqual(before);

			await ui.cdp.insertText("のむ");
			await ui.untilForm((f) => f.fields["title"]?.value === "のむ", "the committed title");
			await new Promise((r) => setTimeout(r, 200));
			// CDP's insertText may not end the composition the way a platform IME's commit does.
			if (!(await events()).some((e) => e.type === "compositionend")) {
				await ui.eval(endCompositionSnippet());
				proof.compositionend = "synthetic";
				await new Promise((r) => setTimeout(r, 100));
			}
			await modEnterCommitted();
			await ui.untilDisk(`${LIVE_FOLDERS.vocab}/のむ.md`).catch(async (e: unknown) => {
				const files = (await listVault(session.vaultPath)).map((x) => x.path);
				throw new Error(`${e instanceof Error ? e.message : String(e)}\nVault: ${JSON.stringify(files)}\nForm: ${JSON.stringify(await ui.form())}\nEvents: ${JSON.stringify(await events())}`);
			});
			console.log(`[live] IME proof: Mod+Enter via ${proof.modEnter}, compositionend ${proof.compositionend}`);
			await new Promise((r) => setTimeout(r, 1_000));
			expect((await vocabFiles()).filter((f) => !before.includes(f)), "exactly one note, no second submit from a late keydown").toEqual([`${LIVE_FOLDERS.vocab}/のむ.md`]);
		});
	});
});

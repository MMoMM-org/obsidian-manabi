/**
 * `manabi-home` (T5.5; mockups/index.html: Home, states With notes, First
 * note and Not initialised; PRD Feature 14).
 */

import { afterEach, describe, expect, it } from "vitest";
import { FORM_VIEW_TYPE, FormView } from "../../../src/ui/forms/FormView";
import { BOOK, CH0, CH1, book, chapter, tagged, vocabIn } from "./fixtures";
import { R, button, buttons, links, note, settle, textOf, viewEnv, type ViewEnv } from "./harness";

const HOME = "Manabi.md";
const HOME_NOTE = "---\ncssclasses: [manabi-home]\n---\n";
const REPO = "https://github.com/MMoMM-org/obsidian-manabi";

afterEach(() => {
	document.body.empty();
});

function tiles(el: HTMLElement): string[] {
	return [...el.querySelectorAll(".mnb-home-stat")].map((t) => textOf(t as HTMLElement));
}

function recentRows(el: HTMLElement): string[] {
	return [...el.querySelectorAll(".mnb-home-recent li")].map((li) => textOf(li as HTMLElement));
}

function guideLinks(el: HTMLElement): HTMLAnchorElement[] {
	return [...el.querySelectorAll<HTMLAnchorElement>("a.external-link")];
}

function hasWelcome(el: HTMLElement): boolean {
	return el.querySelector(".mnb-home-welcome") !== null;
}

async function openForms(env: ViewEnv): Promise<string[]> {
	await settle();
	return env.app.workspace.getLeavesOfType(FORM_VIEW_TYPE).map((leaf) => {
		const target = leaf.view instanceof FormView ? leaf.view.target() : null;
		return target?.mode === "create" ? `${target.kind}:${target.context === null ? "-" : target.context.path}` : "?";
	});
}

/** A vault with a book, two chapters and study notes written oldest first. */
function studyVault(): Record<string, string> {
	return {
		[HOME]: HOME_NOTE,
		[BOOK]: book(),
		[CH0]: chapter("GenSV1", 0),
		[CH1]: chapter("GenSV1", 1),
		"Vocab/さようなら.md": vocabIn("GenSV1C00"),
		"Kanji/食.md": tagged("kanji", [`${R}/chapter/gensv1c01`]),
		"Vocab/食べる.md": vocabIn("GenSV1C01", {}, "verb"),
		"Grammar/〜ている.md": tagged("grammar", []),
		"Notes/plain.md": note(["other"]),
	};
}

describe("manabi-home with notes", () => {
	it("AC-14.1 shows counts for every note type, zeros included, in kind order", async () => {
		const env = await viewEnv({ files: studyVault() });
		const block = await env.render("manabi-home", HOME);
		expect(tiles(block.el)).toEqual(["2 vocab", "1 kanji", "1 grammar", "0 collections", "0 notes", "1 books", "2 chapters", "0 exercises"]);
	});

	it("AC-14.1 lists recently changed study notes newest first with kind and time", async () => {
		const env = await viewEnv({ files: studyVault() });
		const block = await env.render("manabi-home", HOME);
		const rows = recentRows(block.el);
		expect(rows.map((r) => r.split(" ")[0])).toEqual(["〜ている", "食べる", "食", "さようなら"]);
		expect(rows[0]).toMatch(/^〜ている grammar · today \d\d:\d\d$/);
	});

	it("AC-14.1 caps the recent list at 10 notes", async () => {
		const files: Record<string, string> = { [HOME]: HOME_NOTE };
		for (let i = 0; i < 12; i++) files[`Vocab/w${String(i).padStart(2, "0")}.md`] = vocabIn(null);
		const env = await viewEnv({ files });
		const block = await env.render("manabi-home", HOME);
		expect(recentRows(block.el)).toHaveLength(10);
		expect(recentRows(block.el)[0]).toMatch(/^w11 /);
	});

	it("AC-14.1 Continue with links the chapter of the newest note with a chapter tag and names that note", async () => {
		const env = await viewEnv({ files: studyVault() });
		const block = await env.render("manabi-home", HOME);
		const section = block.el.querySelector(".mnb-home-continue") as HTMLElement;
		expect(links(section)).toEqual(["GenSV1C01 - あいさつ"]);
		expect(textOf(section)).toMatch(/last changed note: 食べる, today \d\d:\d\d$/);
	});

	it("AC-14.1 a newer note without a chapter tag does not blank Continue with", async () => {
		const env = await viewEnv({ files: studyVault() });
		const block = await env.render("manabi-home", HOME);
		await env.write("Vocab/untagged.md", vocabIn(null));
		expect(recentRows(block.el)[0]).toMatch(/^untagged /);
		expect(links(block.el.querySelector(".mnb-home-continue") as HTMLElement)).toEqual(["GenSV1C01 - あいさつ"]);
	});

	it("names a last chapter whose chapter note is missing", async () => {
		const env = await viewEnv({ files: { [HOME]: HOME_NOTE, "Vocab/a.md": vocabIn("GenSV1C07") } });
		const block = await env.render("manabi-home", HOME);
		expect(textOf(block.el.querySelector(".mnb-home-continue") as HTMLElement)).toContain("Missing: chapter “gensv1c07”");
	});

	it("omits Continue with when no study note has a chapter tag", async () => {
		const env = await viewEnv({ files: { [HOME]: HOME_NOTE, "Vocab/a.md": vocabIn(null) } });
		const block = await env.render("manabi-home", HOME);
		expect(block.el.querySelector(".mnb-home-continue")).toBeNull();
		expect(recentRows(block.el)).toHaveLength(1);
	});

	it("shows neither the welcome nor the guide once set up", async () => {
		const env = await viewEnv({ files: studyVault() });
		const block = await env.render("manabi-home", HOME);
		expect(hasWelcome(block.el)).toBe(false);
		expect(guideLinks(block.el)).toEqual([]);
		expect(buttons(block.el)).toEqual([]);
	});

	it("re-renders when a study note changes", async () => {
		const env = await viewEnv({ files: studyVault() });
		const block = await env.render("manabi-home", HOME);
		await env.remove("Kanji/食.md");
		expect(tiles(block.el)[1]).toBe("0 kanji");
		expect(recentRows(block.el).some((r) => r.startsWith("食 "))).toBe(false);
	});

	it("shows Loading index… while the index builds, then the overview", async () => {
		const env = await viewEnv({ files: studyVault(), indexReady: false });
		const block = await env.render("manabi-home", HOME);
		expect(textOf(block.el)).toBe("Loading index…");
		await env.startIndex();
		await settle();
		expect(tiles(block.el)[0]).toBe("2 vocab");
	});
});

describe("manabi-home welcome", () => {
	it("AC-14.2 with no Manabi note: welcome with both actions and the guide link", async () => {
		const env = await viewEnv({ files: { [HOME]: HOME_NOTE, "Notes/plain.md": note(["other"]) } });
		const block = await env.render("manabi-home", HOME);
		const welcome = block.el.querySelector(".mnb-home-welcome") as HTMLElement;
		expect(textOf(welcome)).toContain("Welcome. Start with one word or register your textbook.");
		expect(buttons(welcome)).toEqual(["Create your first vocab", "Add a book"]);
		const guide = guideLinks(block.el);
		expect(guide.map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target")])).toEqual([["Read the Manabi guide ↗", REPO, "_blank"]]);
		expect(textOf(guide[0]?.parentElement as HTMLElement)).toBe("Need more information? Read the Manabi guide ↗ (opens webpage)");
		expect(tiles(block.el)).toEqual([]);
	});

	it("AC-14.2 Create your first vocab and Add a book open create forms without context", async () => {
		const env = await viewEnv({ files: { [HOME]: HOME_NOTE } });
		const block = await env.render("manabi-home", HOME);
		button(block.el, "Create your first vocab").click();
		button(block.el, "Add a book").click();
		expect(await openForms(env)).toEqual(["vocab:-", "book:-"]);
	});

	it("AC-14.2 the welcome disappears once a Manabi note exists", async () => {
		const env = await viewEnv({ files: { [HOME]: HOME_NOTE } });
		const block = await env.render("manabi-home", HOME);
		expect(hasWelcome(block.el)).toBe(true);
		await env.write("Vocab/a.md", vocabIn(null));
		expect(hasWelcome(block.el)).toBe(false);
		expect(tiles(block.el)[0]).toBe("1 vocab");
	});
});

describe("manabi-home initialisation", () => {
	it.each(["never", "dismissed"] as const)("AC-14.3 offers Initialize vault while initState is %s", async (state) => {
		const env = await viewEnv({ files: studyVault(), initState: state });
		const block = await env.render("manabi-home", HOME);
		const banner = block.el.querySelector(".mnb-banner") as HTMLElement;
		expect(textOf(banner)).toBe("Manabi has not set up its folders and templates in this vault yet. Initialize vault");
		button(banner, "Initialize vault").click();
		expect(env.initializeCalls).toBe(1);
	});

	it("AC-14.3 the banner comes first, then the overview, with the guide once", async () => {
		const env = await viewEnv({ files: studyVault(), initState: "never" });
		const block = await env.render("manabi-home", HOME);
		const first = block.el.firstElementChild as HTMLElement;
		expect(first.classList.contains("mnb-banner")).toBe(true);
		expect(tiles(block.el)).toHaveLength(8);
		expect(guideLinks(block.el)).toHaveLength(1);
	});

	it("AC-14.3 in an empty vault the banner comes before the welcome, with the guide once", async () => {
		const env = await viewEnv({ files: { [HOME]: HOME_NOTE }, initState: "dismissed" });
		const block = await env.render("manabi-home", HOME);
		expect((block.el.firstElementChild as HTMLElement).classList.contains("mnb-banner")).toBe(true);
		expect(hasWelcome(block.el)).toBe(true);
		expect(guideLinks(block.el)).toHaveLength(1);
	});

	it("AC-14.3 hides Initialize vault once initState becomes done", async () => {
		const env = await viewEnv({ files: studyVault(), initState: "never" });
		const block = await env.render("manabi-home", HOME);
		env.setInitState("done");
		expect(block.el.querySelector(".mnb-banner")).toBeNull();
		expect(buttons(block.el)).toEqual([]);
	});

	it("stops listening to initState changes once unloaded", async () => {
		const env = await viewEnv({ files: studyVault(), initState: "never" });
		const block = await env.render("manabi-home", HOME);
		block.unload();
		env.setInitState("done");
		expect(block.el.querySelector(".mnb-banner")).not.toBeNull();
	});
});

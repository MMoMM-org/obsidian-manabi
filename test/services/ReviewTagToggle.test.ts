/**
 * ReviewTagToggle against the behavioural fake vault (spec 002 T2.3; SDD
 * Internal API Changes, Error Handling, ADR-5): adds the derived review tags
 * when the note has none, removes every tag under the review root otherwise,
 * inside one `processFrontMatter` callback that re-checks `handsoff`.
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { TFile, type App } from "../__mocks__/obsidian";
import { makeApp } from "../helpers/makeApp";
import { settingsWith } from "../kinds/fixtures";
import { createPluginShim } from "../../src/adapters/PluginShim";
import type { Settings } from "../../src/core/settings";
import { ReviewTagToggle, type ToggleResult } from "../../src/services/ReviewTagToggle";

const GRAMMAR = "Grammar/てもいい.md";
const VOCAB = "Vocab/猫.md";
const BODY = "\nBody stays.\n\nてもいい:::may <!--SR:!2026-12-01,3,250-->\n";

function note(fm: string, body = BODY): string {
	return `---\n${fm}---\n${body}`;
}

const REVIEWED_GRAMMAR = `tags:
  - manabi/grammar
  - fukushuu
  - fukushuu/grammar
  - fukushuu/hand-made/sub
  - mine
sr-due: 2026-12-01
sr-interval: 3
sr-ease: 250
meaning_en: may
`;

const CHAPTER_VOCAB = `tags:
  - manabi/vocab/noun
  - manabi/chapter/gensv1c03
  - manabi/book/gensv1
  - mine
reading: ねこ
`;

interface Setup {
	app: App;
	toggle: ReviewTagToggle;
	file(path: string): TFile;
}

function setup(files: Record<string, string>, patch?: Parameters<typeof settingsWith>[0]): Setup {
	const app = makeApp({ files });
	const settings: Settings = settingsWith(patch);
	const toggle = new ReviewTagToggle({ app: app as never, shim: createPluginShim(app as never), settings: () => settings });
	return { app, toggle, file: (path) => app.vault.getFileByPath(path) as TFile };
}

function fmOf(app: App, path: string): Record<string, unknown> {
	const text = app.vault.contentOf(path) ?? "";
	const m = /^---\n([\s\S]*?)\n?---\n/.exec(text);
	return (m ? YAML.parse(m[1] ?? "") : {}) as Record<string, unknown>;
}

function bodyOf(app: App, path: string): string {
	return (app.vault.contentOf(path) ?? "").replace(/^---\n[\s\S]*?\n---\n/, "");
}

async function run(s: Setup, path: string): Promise<ToggleResult> {
	return s.toggle.toggle(s.file(path) as never);
}

describe("ReviewTagToggle.toggle adds review tags (RV-3.1)", () => {
	it("RV-3.1 a vocab note without review tags gets its kind and chapter review tags; the message names them", async () => {
		const s = setup({ [VOCAB]: note(CHAPTER_VOCAB) });
		const res = await run(s, VOCAB);
		expect(res).toEqual({
			ok: true,
			change: "added",
			tags: ["fukushuu/vocab/noun", "fukushuu/chapter/gensv1c03"],
			message: "Added review tags: #fukushuu/vocab/noun, #fukushuu/chapter/gensv1c03",
		});
		expect(fmOf(s.app, VOCAB)["tags"]).toEqual([
			"manabi/vocab/noun",
			"manabi/chapter/gensv1c03",
			"manabi/book/gensv1",
			"mine",
			"fukushuu/vocab/noun",
			"fukushuu/chapter/gensv1c03",
		]);
		expect(fmOf(s.app, VOCAB)["reading"]).toBe("ねこ");
		expect(bodyOf(s.app, VOCAB)).toBe(BODY);
	});

	it("RV-3.1 reads frontmatter tags written as a comma or space separated string", async () => {
		const s = setup({ [GRAMMAR]: note("tags: manabi/grammar, mine\n") });
		const res = await run(s, GRAMMAR);
		expect(res).toMatchObject({ ok: true, change: "added", tags: ["fukushuu/grammar"] });
		expect(fmOf(s.app, GRAMMAR)["tags"]).toEqual(["manabi/grammar", "mine", "fukushuu/grammar"]);
	});

	it("RV-3.1 uses Spaced Repetition's review tag while it is followed", async () => {
		const app = makeApp({ files: { [GRAMMAR]: note("tags: [manabi/grammar]\n") }, plugins: { spacedRepetition: { tagsToReview: ["#review"] } } });
		const settings = settingsWith();
		const toggle = new ReviewTagToggle({ app: app as never, shim: createPluginShim(app as never), settings: () => settings });
		const res = await toggle.toggle(app.vault.getFileByPath(GRAMMAR) as never);
		expect(res).toMatchObject({ ok: true, change: "added", message: "Added review tags: #review/grammar" });
	});

	it("RV-3.4 still adds review tags while the note's kind is switched off for creation", async () => {
		const s = setup({ [GRAMMAR]: note("tags: [manabi/grammar]\n") }, { reviews: { enabled: true, tag: "fukushuu", kinds: { vocab: true, kanji: true, grammar: false, note: true } } });
		expect(await run(s, GRAMMAR)).toMatchObject({ ok: true, change: "added", tags: ["fukushuu/grammar"] });
	});

	it("a note whose kind tag is only inline gets its chapter review tags only", async () => {
		const s = setup({ [VOCAB]: note("tags: [manabi/chapter/gensv1c03]\n", "\n#manabi/vocab/noun\n") });
		const res = await run(s, VOCAB);
		expect(res).toMatchObject({ ok: true, change: "added", tags: ["fukushuu/chapter/gensv1c03"] });
		expect(fmOf(s.app, VOCAB)["tags"]).toEqual(["manabi/chapter/gensv1c03", "fukushuu/chapter/gensv1c03"]);
	});

	it("a note with nothing to derive is left unchanged and the message says no kind tag was found", async () => {
		const text = note("tags: [mine]\n", "\n#manabi/grammar\n");
		const s = setup({ [GRAMMAR]: text });
		const res = await run(s, GRAMMAR);
		expect(res).toEqual({ ok: false, reason: "no-kind-tag", message: "No kind tag found in the note's properties, so there are no review tags to add." });
		expect(s.app.vault.contentOf(GRAMMAR)).toBe(text);
	});
});

describe("ReviewTagToggle.toggle removes review tags (RV-3.2)", () => {
	it("RV-3.2 removes every tag under the review root; sr-due, sr-interval, sr-ease, other tags and the body stay", async () => {
		const s = setup({ [GRAMMAR]: note(REVIEWED_GRAMMAR) });
		const res = await run(s, GRAMMAR);
		expect(res).toEqual({
			ok: true,
			change: "removed",
			tags: ["fukushuu", "fukushuu/grammar", "fukushuu/hand-made/sub"],
			message: "Removed review tags: #fukushuu, #fukushuu/grammar, #fukushuu/hand-made/sub",
		});
		const fm = fmOf(s.app, GRAMMAR);
		expect(fm["tags"]).toEqual(["manabi/grammar", "mine"]);
		expect(fm).toMatchObject({ "sr-interval": 3, "sr-ease": 250, meaning_en: "may" });
		expect(String(fm["sr-due"])).toContain("2026-12-01");
		expect(bodyOf(s.app, GRAMMAR)).toBe(BODY);
	});

	it("RV-3.2 leaves tags that only share the root's prefix", async () => {
		const s = setup({ [GRAMMAR]: note("tags: [manabi/grammar, fukushuu/grammar, fukushuuxyz]\n") });
		await run(s, GRAMMAR);
		expect(fmOf(s.app, GRAMMAR)["tags"]).toEqual(["manabi/grammar", "fukushuuxyz"]);
	});

	it("RV-3.1 RV-3.2 running twice restores the review tags", async () => {
		const s = setup({ [GRAMMAR]: note("tags: [manabi/grammar, fukushuu, fukushuu/grammar]\n") });
		expect(await run(s, GRAMMAR)).toMatchObject({ change: "removed" });
		expect(fmOf(s.app, GRAMMAR)["tags"]).toEqual(["manabi/grammar"]);
		expect(await run(s, GRAMMAR)).toMatchObject({ change: "added", tags: ["fukushuu/grammar"] });
		expect(fmOf(s.app, GRAMMAR)["tags"]).toEqual(["manabi/grammar", "fukushuu/grammar"]);
	});
});

describe("ReviewTagToggle.toggle refuses (RV-3.5, Error Handling)", () => {
	it("RV-3.5 a failing frontmatter write leaves the note unchanged and the message gives the reason", async () => {
		const text = note("tags: [manabi/grammar]\n");
		const s = setup({ [GRAMMAR]: text });
		s.app.vault.failNext("process", new Error("bad indentation of a mapping entry"));
		const res = await run(s, GRAMMAR);
		expect(res).toMatchObject({ ok: false, reason: "write-failed" });
		expect(res.message).toContain("bad indentation of a mapping entry");
		expect(res.message).toMatch(/^The note was not changed/);
		expect(s.app.vault.contentOf(GRAMMAR)).toBe(text);
	});

	it("RV-3.5 invalid YAML in the frontmatter leaves the note unchanged", async () => {
		const text = "---\ntags: [manabi/grammar\nmeaning: : :\n---\n#manabi/grammar\n";
		const s = setup({ [GRAMMAR]: text });
		const res = await run(s, GRAMMAR);
		expect(res).toMatchObject({ ok: false, reason: "write-failed" });
		expect(s.app.vault.contentOf(GRAMMAR)).toBe(text);
	});

	it("refuses a handsoff note, frontmatter or inline, and writes nothing", async () => {
		for (const text of [note("tags: [manabi/grammar, handsoff]\n"), note("tags: [manabi/grammar]\n", "\n#handsoff\n")]) {
			const s = setup({ [GRAMMAR]: text });
			const res = await run(s, GRAMMAR);
			expect(res).toEqual({ ok: false, reason: "handsoff", message: "This note is tagged handsoff. Manabi never changes it." });
			expect(s.app.vault.contentOf(GRAMMAR)).toBe(text);
			expect(s.app.vault.writeLog).toEqual([]);
		}
	});

	it("re-checks handsoff inside the frontmatter write", async () => {
		const app = makeApp({ files: { [GRAMMAR]: note("tags: [manabi/grammar]\n") } });
		const settings = settingsWith();
		// The note turns handsoff between the cache check and the write (another device).
		const fileManager = {
			processFrontMatter: async (file: TFile, fn: (fm: Record<string, unknown>) => void): Promise<void> => {
				await app.vault.modify(file, note("tags: [manabi/grammar, handsoff]\n"));
				await app.fileManager.processFrontMatter(file, fn);
			},
		};
		const toggle = new ReviewTagToggle({ app: { metadataCache: app.metadataCache, fileManager } as never, shim: createPluginShim(app as never), settings: () => settings });
		const res = await toggle.toggle(app.vault.getFileByPath(GRAMMAR) as never);
		expect(res).toMatchObject({ ok: false, reason: "handsoff" });
		expect(fmOf(app, GRAMMAR)["tags"]).toEqual(["manabi/grammar", "handsoff"]);
	});

	it("writes nothing when no valid review tag exists and points to the settings", async () => {
		const text = note("tags: [fukushuu/grammar]\n");
		const s = setup({ [GRAMMAR]: text }, { tagRoot: "fukushuu" });
		const res = await run(s, GRAMMAR);
		expect(res).toMatchObject({ ok: false, reason: "no-root" });
		expect(res.message).toMatch(/no valid review tag/i);
		expect(res.message).toMatch(/settings/i);
		expect(s.app.vault.contentOf(GRAMMAR)).toBe(text);
	});

	it("refuses a note of a kind without review tags", async () => {
		const path = "Books/Genki.md";
		const text = note("tags: [manabi/book]\n");
		const s = setup({ [path]: text });
		expect(await run(s, path)).toMatchObject({ ok: false, reason: "not-reviewable" });
		expect(s.app.vault.contentOf(path)).toBe(text);
	});
});

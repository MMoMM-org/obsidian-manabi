/**
 * The docs screenshot command's logic (spec 004, T1.3): `--only` parsing,
 * the per-shot loop (scene, region, capture, brightness check, write),
 * what a failure keeps and leaves for diagnosis, the report and the exit
 * signal; and the invariants of the shot registry. Obsidian is a fake
 * stage here: the live wiring is `driverStage` on the Mac.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ScreenshotClip } from "../live/cdp";
import { CleanupStack } from "../live/cleanups";
import { DEMO_NOTES, DOC_SHOTS, VOCAB_FORM, type DocShot, type Region } from "../live/docScenes";
import { DOC_WINDOW, parseShotArgs, runDocShots, type FrameOptions, type ShotFrame, type ShotStage } from "../live/docShots";
import type { Driver } from "../live/driver";
import { encodePng, solid } from "./pngFixture";

const LIGHT = encodePng(solid(4, 3, 230));
const DARK = encodePng(solid(4, 3, 20));
const WHOLE = encodePng(solid(6, 5, 200));

interface FakeOptions {
	/** Rect per selector/heading; missing ⇒ the region is not found. */
	rects?: Record<string, ScreenshotClip>;
	/** Image a clipped shot returns, per shot name (default LIGHT). */
	images?: Record<string, Buffer>;
	resetFails?: string;
	/** What an unclipped shot returns (default WHOLE). */
	whole?: Buffer;
}

/** A stage that records what the runner asked of it. */
function fakeStage(opts: FakeOptions = {}): ShotStage & { calls: string[]; frames: FrameOptions[]; current: { name: string } } {
	const calls: string[] = [];
	const frames: FrameOptions[] = [];
	const current = { name: "" };
	const cleanups = new CleanupStack();
	const keyOf = (region: Exclude<Region, "window">) => ("selector" in region ? region.selector : "heading" in region ? region.heading : region.editorLines.from);
	return {
		calls,
		frames,
		current,
		ui: { onCleanup: (c: () => void) => cleanups.add(c) } as unknown as Driver,
		cleanups,
		reset: () => {
			calls.push("reset");
			if (opts.resetFails !== undefined) return Promise.reject(new Error(opts.resetFails));
			return Promise.resolve();
		},
		diagnose: () => Promise.resolve({ leaves: ["markdown:Manabi.md"] }),
		openFrame: (options): Promise<ShotFrame> => {
			calls.push("open");
			frames.push(options);
			return Promise.resolve({
				rect: (region) => Promise.resolve(opts.rects?.[keyOf(region)] ?? null),
				shoot: (clip) => {
					calls.push(clip === undefined ? "shoot:window" : "shoot:clip");
					return Promise.resolve(clip === undefined ? (opts.whole ?? WHOLE) : (opts.images?.[current.name] ?? LIGHT));
				},
				settle: () => Promise.resolve(),
				close: () => {
					calls.push("close");
					return Promise.resolve();
				},
			});
		},
	};
}

const shot = (name: string, region: Region = { selector: ".view-content" }, scene: DocShot["scene"] = () => Promise.resolve()): DocShot => ({ name, region, scene });

/** A shot whose scene records its name on the stage, so the fake knows which image to return. */
const tracked = (stage: { current: { name: string } }, s: DocShot): DocShot => ({
	...s,
	scene: async (ui) => {
		stage.current.name = s.name;
		await s.scene(ui);
	},
});

let dir: string;
let images: string;
let report: string;

beforeEach(async () => {
	dir = await mkdtemp(path.join(tmpdir(), "doc-shots-"));
	images = path.join(dir, "images");
	report = path.join(dir, "out");
});

afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

const run = (stage: ShotStage, shots: readonly DocShot[], only?: readonly string[], log: string[] = []) => runDocShots(stage, shots, { images, report, obsidian: "1.15.0", log: (l) => log.push(l), only });

describe("parseShotArgs", () => {
	const names = ["note-book", "form-new-vocab", "readme-home"];

	it("UD-5.4 takes every shot without --only", () => {
		expect(parseShotArgs([], names)).toEqual({ only: null });
	});

	it("UD-5.4 reads a comma list after --only (also --only=…), trimmed and without duplicates", () => {
		expect(parseShotArgs(["--only", "form-new-vocab, note-book,note-book"], names)).toEqual({ only: ["form-new-vocab", "note-book"] });
		expect(parseShotArgs(["--only=readme-home"], names)).toEqual({ only: ["readme-home"] });
	});

	it("UD-5.4 rejects an unknown name, listing the valid ones", () => {
		expect(() => parseShotArgs(["--only", "note-book,note-bok"], names)).toThrow(/Unknown shot "note-bok".*note-book, form-new-vocab, readme-home/s);
	});

	it("rejects an empty --only and unknown arguments", () => {
		expect(() => parseShotArgs(["--only"], names)).toThrow(/--only needs/);
		expect(() => parseShotArgs(["--only", ""], names)).toThrow(/--only needs/);
		expect(() => parseShotArgs(["--fast"], names)).toThrow(/Unknown argument "--fast"/);
	});
});

describe("runDocShots", () => {
	it("UD-5.1 writes a taken shot as <images>/<name>.png through a temp file, nothing else left there", async () => {
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		const result = await run(stage, [tracked(stage, shot("note-book"))]);
		expect(await readFile(path.join(images, "note-book.png"))).toEqual(LIGHT);
		expect(await readdir(images)).toEqual(["note-book.png"]);
		expect(result.shots[0]).toMatchObject({ name: "note-book", file: "note-book.png", status: "taken", bytes: LIGHT.length, width: 4, height: 3, cleanupErrors: [] });
		expect(result.shots[0]?.brightness).toBeCloseTo(230, 0);
		expect(stage.calls).toEqual(["reset", "open", "shoot:clip", "close"]);
	});

	it("UD-8.1 takes a \"window\" shot unclipped", async () => {
		const stage = fakeStage();
		await run(stage, [shot("readme-home", "window")]);
		expect(stage.calls).toContain("shoot:window");
		expect(await readFile(path.join(images, "readme-home.png"))).toEqual(WHOLE);
	});

	it("UD-5.3 a failed scene keeps the old image byte-identical and leaves the window and its state in failed/", async () => {
		const stage = fakeStage();
		await writeFile(path.join(await mkdirp(images), "note-book.png"), "old image");
		const result = await run(stage, [shot("note-book", { selector: ".view-content" }, () => Promise.reject(new Error("Cannot open Genki Vol 1.md: not in the vault")))]);
		expect(await readFile(path.join(images, "note-book.png"), "utf8")).toBe("old image");
		expect(result.shots[0]).toMatchObject({ status: "failed", reason: "Cannot open Genki Vol 1.md: not in the vault" });
		expect(await readFile(path.join(report, "failed", "note-book.png"))).toEqual(WHOLE);
		const state = JSON.parse(await readFile(path.join(report, "failed", "note-book.json"), "utf8")) as Record<string, unknown>;
		expect(state).toMatchObject({ name: "note-book", reason: "Cannot open Genki Vol 1.md: not in the vault", region: ".view-content", window: { leaves: ["markdown:Manabi.md"] } });
	});

	it("UD-5.3 a missing region fails the shot naming the region", async () => {
		const stage = fakeStage();
		const result = await run(stage, [shot("settings-romaji", { heading: "Romaji" })]);
		expect(result.shots[0]).toMatchObject({ status: "failed" });
		expect(result.shots[0]?.reason).toMatch(/region not found: the settings section "Romaji"/);
		expect(existsSync(path.join(images, "settings-romaji.png"))).toBe(false);
		expect(existsSync(path.join(report, "failed", "settings-romaji.png"))).toBe(true);
		expect(existsSync(path.join(report, "failed", "settings-romaji.json"))).toBe(true);
	});

	it("UD-4.2 a region that runs past the window fails with its size instead of a cut-off picture", async () => {
		const stage = fakeStage({ rects: { ".modal": { x: 100, y: 50, width: 600, height: 900 } } });
		const result = await run(stage, [shot("setup-preview", { selector: ".modal" })]);
		expect(result.shots[0]?.reason).toMatch(/region \.modal is 600 × 900 at 100, 50: outside the 1200 × 800 window/);
	});

	it("opens a clipped shot's frame at its own height with the status bar hidden, and checks the region against that height", async () => {
		const stage = fakeStage({ rects: { ".modal": { x: 100, y: 50, width: 600, height: 900 } } });
		const result = await run(stage, [{ ...shot("settings-folders", { selector: ".modal" }), height: 1000 }, shot("readme-home", "window")]);
		expect(result.shots.map((s) => s.status)).toEqual(["taken", "taken"]);
		expect(stage.frames).toEqual([
			{ height: 1000, hideStatusBar: true },
			{ height: DOC_WINDOW.height, hideStatusBar: false },
		]);
	});

	it("UD-4.1 a dark image fails with its brightness and is not written", async () => {
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } }, images: { "note-kanji": DARK } });
		await writeFile(path.join(await mkdirp(images), "note-kanji.png"), "old");
		const result = await run(stage, [tracked(stage, shot("note-kanji"))]);
		expect(result.shots[0]?.status).toBe("failed");
		expect(result.shots[0]?.reason).toMatch(/mean brightness 20 is too dark for light/);
		expect(await readFile(path.join(images, "note-kanji.png"), "utf8")).toBe("old");
		expect(await readdir(images)).toEqual(["note-kanji.png"]);
		expect(existsSync(path.join(report, "failed", "note-kanji.json"))).toBe(true);
	});

	it("UD-5.3 goes on after a failure, and a failed clean step fails only that shot", async () => {
		const ok = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		const result = await run(ok, [shot("a-shot", { heading: "Nowhere" }), shot("b-shot")]);
		expect(result.shots.map((s) => s.status)).toEqual(["failed", "taken"]);

		const stuck = fakeStage({ resetFails: "closeAll: still open after close buttons, Escape and a backdrop click: modal" });
		const blocked = await run(stuck, [shot("c-shot")]);
		expect(blocked.shots[0]).toMatchObject({ status: "failed", reason: expect.stringContaining("closeAll: still open") as unknown });
	});

	it("records failed undo steps in cleanupErrors and drains the stack after each shot", async () => {
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		const scene: DocShot["scene"] = (ui) => {
			ui.onCleanup(() => {
				throw new Error("template not restored");
			});
			return Promise.resolve();
		};
		const result = await run(stage, [shot("template-updates", { selector: ".view-content" }, scene)]);
		expect(result.shots[0]).toMatchObject({ status: "taken", cleanupErrors: ["template not restored"] });
		expect(stage.cleanups.size).toBe(0);
	});

	it("a failed write or rename removes the temp file, keeps the old target and fails the shot", async () => {
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		const target = path.join(images, "note-book.png");
		await mkdirp(target);
		await writeFile(path.join(target, "keep"), "old");
		const result = await run(stage, [shot("note-book")]);
		expect(result.shots[0]?.status).toBe("failed");
		expect(await readdir(images)).toEqual(["note-book.png"]);
		expect(await readFile(path.join(target, "keep"), "utf8")).toBe("old");
	});

	it("a failed write of the whole window keeps the original reason and the diagnosis", async () => {
		const stage = fakeStage({ whole: 42 as unknown as Buffer });
		const result = await run(stage, [shot("settings-romaji", { heading: "Romaji" })]);
		expect(result.shots[0]?.reason).toMatch(/region not found/);
		const state = JSON.parse(await readFile(path.join(report, "failed", "settings-romaji.json"), "utf8")) as Record<string, unknown>;
		expect(state).toMatchObject({ reason: expect.stringMatching(/region not found/) as unknown, window: { leaves: ["markdown:Manabi.md"] } });
	});

	it("names the failed undo steps in a taken shot's progress line", async () => {
		const log: string[] = [];
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		const scene: DocShot["scene"] = (ui) => {
			ui.onCleanup(() => {
				throw new Error("template not restored\nstack");
			});
			ui.onCleanup(() => {
				throw new Error("tab left open");
			});
			return Promise.resolve();
		};
		await run(stage, [shot("template-updates", { selector: ".view-content" }, scene)], undefined, log);
		expect(log).toEqual([expect.stringMatching(/^template-updates: taken — 2 cleanup errors: /) as unknown]);
	});

	it("UD-5.2 prints each shot's result, the summary, and failed() tells the exit code", async () => {
		const log: string[] = [];
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		const result = await run(stage, [shot("note-book"), shot("note-chapter", { heading: "Gone" }), shot("note-vocab")], undefined, log);
		expect(log).toEqual(["note-book: taken", expect.stringMatching(/^note-chapter: failed — region not found/) as unknown, "note-vocab: taken"]);
		expect(result.summary()).toBe("taken 2 · failed 1: note-chapter");
		expect(result.failed()).toBe(true);

		const clean = await run(fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } }), [shot("note-book")]);
		expect(clean.summary()).toBe("taken 1 · failed 0");
		expect(clean.failed()).toBe(false);
	});

	it("prints only the first line of a long reason; the report keeps all of it", async () => {
		const log: string[] = [];
		const stage = fakeStage();
		const result = await run(stage, [shot("note-book", { selector: ".x" }, () => Promise.reject(new Error("timed out waiting for the vocab card\nWindow: {…}")))], undefined, log);
		expect(log).toEqual(["note-book: failed — timed out waiting for the vocab card"]);
		expect(result.shots[0]?.reason).toBe("timed out waiting for the vocab card\nWindow: {…}");
	});

	it("UD-5.4 runs only the --only shots; the others are reported as skipped", async () => {
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		const result = await run(stage, [shot("note-book"), shot("note-vocab")], ["note-vocab"]);
		expect(result.shots.map((s) => [s.name, s.status])).toEqual([["note-book", "skipped"], ["note-vocab", "taken"]]);
		expect(stage.calls.filter((c) => c === "reset")).toHaveLength(1);
		expect(result.summary()).toBe("taken 1 · failed 0 · skipped 1");
	});

	it("UD-5.2 writes report.json with every shot, its status and reason, the Obsidian version and the window", async () => {
		const stage = fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } });
		await run(stage, [shot("note-book"), shot("note-vocab", { heading: "Gone" })]);
		const json = JSON.parse(await readFile(path.join(report, "report.json"), "utf8")) as { obsidian: string; window: unknown; shots: Array<Record<string, unknown>> };
		expect(json.obsidian).toBe("1.15.0");
		expect(json.window).toEqual({ width: DOC_WINDOW.width, height: DOC_WINDOW.height });
		expect(json.shots).toHaveLength(2);
		expect(json.shots[0]).toMatchObject({ name: "note-book", file: "note-book.png", status: "taken" });
		expect(json.shots[1]).toMatchObject({ name: "note-vocab", status: "failed", reason: expect.stringContaining("region not found") as unknown });
	});

	it("removes a shot's old diagnosis once it is taken", async () => {
		const failed = path.join(report, "failed");
		await mkdirp(failed);
		await writeFile(path.join(failed, "note-book.png"), "stale");
		await writeFile(path.join(failed, "note-book.json"), "{}");
		await run(fakeStage({ rects: { ".view-content": { x: 0, y: 0, width: 4, height: 3 } } }), [shot("note-book")]);
		expect(await readdir(failed)).toEqual([]);
	});
});

describe("DOC_SHOTS", () => {
	it("UD-4.6 names are unique and kebab-case", () => {
		const names = DOC_SHOTS.map((s) => s.name);
		expect(new Set(names).size).toBe(names.length);
		for (const name of names) expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
	});

	it("UD-8.1 the whole-window shots are exactly the README ones", () => {
		const window = DOC_SHOTS.filter((s) => s.region === "window").map((s) => s.name);
		expect(window.sort()).toEqual(["readme-chapter", "readme-home", "readme-vocab-form"]);
	});

	it("UD-5.1 holds every shot of the SDD's screenshot set", () => {
		expect(DOC_SHOTS.map((s) => s.name).sort()).toEqual(
			[
				"readme-vocab-form", "readme-chapter", "readme-home",
				"setup-preview", "type-picker", "form-new-vocab", "note-book", "form-new-chapter", "note-chapter", "side-panel",
				"note-vocab", "note-kanji", "form-new-kanji", "note-grammar", "note-collection", "note-personal", "note-exercise",
				"flashcard-line", "review-tags",
				"settings-languages", "settings-romaji", "settings-linking", "settings-flashcards", "settings-reviews", "settings-notes", "settings-display", "settings-folders", "settings-templates",
				"template-updates", "quick-switcher-romaji",
			].sort(),
		);
	});

	it("UD-8.1 the README shots keep the 1200 × 800 window; a taller one is only for clipped shots", () => {
		for (const s of DOC_SHOTS.filter((d) => d.region === "window")) expect(s.height, s.name).toBeUndefined();
		for (const s of DOC_SHOTS.filter((d) => d.height !== undefined)) expect(s.height, s.name).toBeGreaterThan(DOC_WINDOW.height);
	});

	it("every note a scene opens is in the demo vault", () => {
		for (const note of Object.values(DEMO_NOTES)) expect(existsSync(path.join(DEMO, note)), note).toBe(true);
	});

	it("the collection shot's collection has member notes in the demo vault", () => {
		const text = readFileSync(path.join(DEMO, DEMO_NOTES.collection), "utf8");
		const code = /^collection_code: (\S+)$/m.exec(text)?.[1];
		expect(code).toBeDefined();
		const tag = new RegExp(`manabi/collection/${code ?? ""}(?![\\w/-])`);
		const members = demoNotes().filter((f) => !f.endsWith(DEMO_NOTES.collection) && tag.test(readFileSync(f, "utf8")));
		expect(members.length).toBeGreaterThan(0);
	});

	it("the vocab the forms type is not in the demo vault (no \"already exists\" banner)", () => {
		const title = VOCAB_FORM.find(([id]) => id === "title")?.[1];
		expect(title).toBeDefined();
		expect(demoNotes().map((f) => path.basename(f, ".md"))).not.toContain(title);
	});
});

const DEMO = path.resolve(import.meta.dirname, "../../manabi-demo");

/** Every Markdown file of the demo vault (absolute paths, NFC as committed). */
function demoNotes(): string[] {
	return readdirSync(DEMO, { recursive: true, encoding: "utf8" })
		.filter((f) => f.endsWith(".md") && !f.startsWith(".obsidian"))
		.map((f) => path.join(DEMO, f));
}

async function mkdirp(p: string): Promise<string> {
	await mkdir(p, { recursive: true });
	return p;
}

/** A Driver that records the settings a scene opens and the page scripts it runs; `evalResult` answers them. */
function recordingDriver(evalResult: (script: string) => unknown): { ui: Driver; opened: string[]; scripts: string[] } {
	const opened: string[] = [];
	const scripts: string[] = [];
	const fake = {
		openSettings: async (tab: string) => {
			opened.push(tab);
		},
		eval: async (script: string) => {
			scripts.push(script);
			return evalResult(script);
		},
		until: async <T>(probe: () => Promise<T>, accept: (value: T) => boolean, what: string) => {
			const value = await probe();
			if (!accept(value)) throw new Error(`timed out waiting for ${what}`);
			return value;
		},
	};
	return { ui: fake as unknown as Driver, opened, scripts };
}

// Spec 005 F4 (issue #46): the linking settings moved onto their own page, so the shot shows that page.
describe("the settings-linking shot", () => {
	const linking = () => DOC_SHOTS.find((s) => s.name === "settings-linking");

	it("clips the whole settings page, not a section of the main page", () => {
		expect(linking()?.region).toEqual({ selector: ".vertical-tab-content" });
	});

	it("opens Manabi's settings, clicks the Linking entry and waits for the page's last row", async () => {
		const { ui, opened, scripts } = recordingDriver((script) => (script.includes("Numbered targets") ? { tab: "Manabi", row: true } : true));

		await linking()?.scene(ui);

		expect(opened).toEqual(["manabi"]);
		expect(scripts.some((s) => s.includes('"Linking"') && s.includes(".click()"))).toBe(true);
		expect(scripts.some((s) => s.includes('"Numbered targets"'))).toBe(true);
	});

	it("fails by name when Manabi's settings have no Linking entry", async () => {
		const { ui } = recordingDriver(() => false);

		await expect(linking()?.scene(ui)).rejects.toThrow(/"Linking"/);
	});
});

/**
 * VaultIndexService against the behavioural fake (SDD ADR-3, ADR-14,
 * Implementation Gotchas): time-sliced build after layout-ready and the first
 * `resolved`, incremental updates, 250 ms debounced merged diffs, clean unload.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App } from "../__mocks__/obsidian";
import { PROP, chapterTag, kindTag, vocabTag } from "../../src/core/schema";
import { defaultData } from "../../src/core/settings";
import type { IndexChange } from "../../src/core/types";
import { VaultIndexService, type VaultIndexServiceOptions } from "../../src/services/VaultIndexService";
import { makeApp } from "../helpers/makeApp";

const settings = defaultData().settings;
const R = settings.tagRoot;
const TEMPLATES = settings.folders.templates;

function noteText(tags: string[], extra = ""): string {
	return `---\ntags: [${tags.map((t) => JSON.stringify(t)).join(", ")}]\n${extra}---\nBody\n`;
}

function kanjiNotes(count: number): Record<string, string> {
	const files: Record<string, string> = {};
	for (let i = 0; i < count; i++) files[`Kanji/k${String(i).padStart(3, "0")}.md`] = noteText([kindTag(R, "kanji")]);
	return files;
}

/** A clock that advances 1 ms on every reading. */
function steppingClock(): () => number {
	let t = 0;
	return () => t++;
}

function service(app: App, options: Partial<VaultIndexServiceOptions> = {}): VaultIndexService {
	const index = new VaultIndexService(app as never, { settings, propWhitelist: ["reading"], ...options });
	index.load();
	return index;
}

/** Runs every build slice and resolves `whenReady`. */
async function built(index: VaultIndexService): Promise<void> {
	await vi.runAllTimersAsync();
	await index.whenReady();
}

function count(index: VaultIndexService): number {
	return index.byKind("kanji").length;
}

function file(app: App, path: string) {
	const f = app.vault.getFileByPath(path);
	if (!f) throw new Error(`missing ${path}`);
	return f;
}

async function createFolders(app: App, path: string): Promise<void> {
	const parts = path.split("/");
	for (let i = 1; i <= parts.length; i++) {
		const folder = parts.slice(0, i).join("/");
		if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
	}
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("VaultIndexService build start", () => {
	it("waits for layout-ready and the first resolved during startup", async () => {
		const app = makeApp({ files: kanjiNotes(3), layoutReady: false });
		const index = service(app);

		await vi.runAllTimersAsync();
		expect(count(index)).toBe(0);
		expect(index.state).toBe("building");

		app._simulateStartup();
		await built(index);

		expect(count(index)).toBe(3);
		expect(index.state).toBe("ready");
	});

	it("does not start on layout-ready alone while a note has no cache yet", async () => {
		const app = makeApp({ files: kanjiNotes(2), layoutReady: false });
		app.metadataCache._withhold("Kanji/k001.md");
		const index = service(app);

		app.workspace._setLayoutReady();
		await vi.runAllTimersAsync();
		expect(count(index)).toBe(0);

		app.metadataCache._release("Kanji/k001.md");
		app.metadataCache._triggerResolved();
		await built(index);
		expect(count(index)).toBe(2);
	});

	it("starts on layout-ready without resolved when every note is cached already (resolved came before load)", async () => {
		const app = makeApp({ files: kanjiNotes(2), layoutReady: false });
		const index = service(app);

		app.workspace._setLayoutReady();
		await built(index);
		expect(count(index)).toBe(2);
		expect(index.state).toBe("ready");
	});

	it("is ready at layout-ready in an empty vault, where Obsidian sends no resolved after load (live 1.15.0)", async () => {
		const app = makeApp({ files: {}, layoutReady: false });
		const index = service(app);

		app.workspace._setLayoutReady();
		await built(index);
		expect(index.state).toBe("ready");
	});

	it("starts at once when the layout was already ready at load (plugin enabled later)", async () => {
		const app = makeApp({ files: kanjiNotes(2) });
		const index = service(app);

		await built(index);

		expect(count(index)).toBe(2);
	});

	it("never rebuilds on a later resolved", async () => {
		const app = makeApp({ files: kanjiNotes(2) });
		const index = service(app);
		await built(index);
		const before = index.get("Kanji/k000.md");
		const changes: IndexChange[] = [];
		index.subscribe({}, (c) => changes.push(c));
		const read = vi.spyOn(app.metadataCache, "getFileCache");

		app.metadataCache._triggerResolved();
		await vi.runAllTimersAsync();

		expect(read).not.toHaveBeenCalled();
		expect(index.get("Kanji/k000.md")).toBe(before);
		expect(changes).toEqual([]);
	});
});

describe("VaultIndexService time-sliced build", () => {
	it("indexes at most 8 ms of notes per slice and yields between slices", async () => {
		const app = makeApp({ files: kanjiNotes(30) });
		const index = service(app, { now: steppingClock() });
		const perTick: number[] = [];

		let last = 0;
		while (index.state === "building") {
			await vi.advanceTimersToNextTimerAsync();
			const now = count(index);
			perTick.push(now - last);
			last = now;
		}

		expect(count(index)).toBe(30);
		expect(perTick.length).toBeGreaterThan(3);
		expect(Math.max(...perTick)).toBeLessThanOrEqual(8);
		expect(perTick.slice(0, -1).every((n) => n > 0)).toBe(true);
		expect(index.lastBuild).toMatchObject({ notes: 30, slices: perTick.filter((n) => n > 0).length });
		expect(index.lastBuild?.longestSliceMs).toBeLessThanOrEqual(9);
	});

	it("is building until the last slice, then ready, and whenReady resolves", async () => {
		const app = makeApp({ files: kanjiNotes(20) });
		const index = service(app, { now: steppingClock() });
		let ready = false;
		void index.whenReady().then(() => (ready = true));

		await vi.advanceTimersToNextTimerAsync();
		expect(index.state).toBe("building");
		expect(ready).toBe(false);
		expect(index.lastBuild).toBeNull();

		await built(index);
		expect(index.state).toBe("ready");
		expect(ready).toBe(true);
	});

	it("resolves whenReady for a caller that asks after the build", async () => {
		const index = service(makeApp({}));
		await built(index);

		await expect(index.whenReady()).resolves.toBeUndefined();
		expect(index.lastBuild).toMatchObject({ notes: 0 });
	});

	it("reads notes from the metadata cache only, never the file text", async () => {
		const app = makeApp({ files: kanjiNotes(10) });
		const read = vi.spyOn(app.vault, "read");
		const cachedRead = vi.spyOn(app.vault, "cachedRead");

		await built(service(app));

		expect(read).not.toHaveBeenCalled();
		expect(cachedRead).not.toHaveBeenCalled();
	});

	it("keeps the frontmatter whitelist, tags and kind from the cache", async () => {
		const path = "Vocab/食べる.md";
		const app = makeApp({ files: { [path]: noteText([vocabTag(R, "verb")], "reading: たべる\nother: x\n") } });
		const index = service(app);
		await built(index);

		expect(index.get(path)).toMatchObject({ kind: "vocab", title: "食べる", tags: [vocabTag(R, "verb")], props: { reading: "たべる" } });
		expect(index.get(path)?.props).not.toHaveProperty("other");
	});

	it("answers book and chapter lookups from the store", async () => {
		const app = makeApp({
			files: {
				"B/MSA1.md": noteText([kindTag(R, "book")], `${PROP.bookCode}: MSA1\n`),
				"B/C02.md": noteText([kindTag(R, "chapter")], `${PROP.bookCode}: MSA1\n${PROP.chapterCode}: MSA1C02\n${PROP.chapterNo}: 2\n`),
				"B/C01.md": noteText([kindTag(R, "chapter")], `${PROP.bookCode}: MSA1\n${PROP.chapterCode}: MSA1C01\n${PROP.chapterNo}: 1\n`),
			},
		});
		const index = service(app);
		await built(index);

		expect(index.bookByCode("MSA1")?.path).toBe("B/MSA1.md");
		expect(index.chapterByCode("MSA1C02")?.path).toBe("B/C02.md");
		expect(index.chaptersOf("MSA1").map((s) => s.path)).toEqual(["B/C01.md", "B/C02.md"]);
	});

	it("never indexes notes in the template folder or saved .new.md templates", async () => {
		const app = makeApp({
			files: { [`${TEMPLATES}/vocab.md`]: noteText([kindTag(R, "kanji")]), "Notes/kanji.new.md": noteText([kindTag(R, "kanji")]) },
		});
		const index = service(app);
		await built(index);

		expect(index.get(`${TEMPLATES}/vocab.md`)).toBeUndefined();
		expect(index.get("Notes/kanji.new.md")).toBeUndefined();
		expect(index.findByName("vocab")).toEqual([]);
	});

	it("keeps the tag root and template folder it was built with until a reload", async () => {
		const live = structuredClone(settings);
		const app = makeApp({
			files: { "K/a.md": noteText([kindTag(R, "kanji")]), "Tpl/b.md": noteText([kindTag(R, "kanji")]) },
		});
		const index = service(app, { settings: live });
		live.tagRoot = "other";
		live.folders.templates = "K";
		await built(index);

		expect(index.get("K/a.md")?.kind).toBe("kanji");
		expect(index.get("Tpl/b.md")?.kind).toBe("kanji");
	});

	it("indexes a note whose cache was missing during the build once changed fires", async () => {
		const app = makeApp({ files: kanjiNotes(2) });
		app.metadataCache._withhold("Kanji/k001.md");
		const index = service(app);
		await built(index);
		expect(index.get("Kanji/k001.md")).toBeUndefined();

		app.metadataCache._release("Kanji/k001.md");

		expect(index.get("Kanji/k001.md")?.kind).toBe("kanji");
	});

	it("skips a note deleted while the build is running", async () => {
		const app = makeApp({ files: kanjiNotes(20) });
		const index = service(app, { now: steppingClock() });
		await vi.advanceTimersToNextTimerAsync();

		await app.vault.delete(file(app, "Kanji/k019.md"));
		await built(index);

		expect(index.get("Kanji/k019.md")).toBeUndefined();
		expect(count(index)).toBe(19);
	});

	it("reports each note once as added when events interleave with the build", async () => {
		const app = makeApp({ files: kanjiNotes(20) });
		const index = service(app, { now: steppingClock() });
		const changes: IndexChange[] = [];
		index.subscribe({}, (c) => changes.push(c));
		await vi.advanceTimersToNextTimerAsync();
		expect(index.get("Kanji/k015.md")).toBeUndefined();
		expect(index.get("Kanji/k016.md")).toBeUndefined();

		await app.vault.rename(file(app, "Kanji/k015.md"), "Kanji/renamed.md");
		await app.vault.modify(file(app, "Kanji/k016.md"), noteText([kindTag(R, "kanji")], "reading: x\n"));
		await app.vault.create("Kanji/new.md", noteText([kindTag(R, "kanji")]));
		await built(index);

		const expected = [...Object.keys(kanjiNotes(20)).filter((p) => p !== "Kanji/k015.md"), "Kanji/renamed.md", "Kanji/new.md"].sort();
		expect(index.byKind("kanji").map((s) => s.path).sort()).toEqual(expected);
		expect(count(index)).toBe(21);
		expect(index.get("Kanji/k016.md")?.props).toEqual({ reading: "x" });
		expect(changes.flatMap((c) => c.added.map((s) => s.path)).sort()).toEqual(expected);
		expect(changes.flatMap((c) => c.changed)).toEqual([]);
		expect(changes.flatMap((c) => c.removed)).toEqual([]);
	});
});

describe("VaultIndexService incremental updates", () => {
	async function ready(files: Record<string, string>): Promise<{ app: App; index: VaultIndexService }> {
		const app = makeApp({ files });
		const index = service(app);
		await built(index);
		return { app, index };
	}

	it("updates a note on changed", async () => {
		const { app, index } = await ready({ "a.md": noteText([kindTag(R, "kanji")]) });

		await app.vault.modify(file(app, "a.md"), noteText([kindTag(R, "grammar")], "reading: x\n"));

		expect(index.get("a.md")).toMatchObject({ kind: "grammar", props: { reading: "x" } });
	});

	it("removes a note on deleted", async () => {
		const { app, index } = await ready({ "a.md": noteText([kindTag(R, "kanji")]) });

		await app.vault.delete(file(app, "a.md"));

		expect(index.get("a.md")).toBeUndefined();
		expect(count(index)).toBe(0);
	});

	it("moves a note on rename, which fires no changed", async () => {
		const { app, index } = await ready({ "a.md": noteText([kindTag(R, "kanji")]) });

		await app.vault.rename(file(app, "a.md"), "b.md");

		expect(index.get("a.md")).toBeUndefined();
		expect(index.get("b.md")?.title).toBe("b");
	});

	it("moves every note of a renamed folder", async () => {
		const { app, index } = await ready(kanjiNotes(3));
		const folder = app.vault.getAbstractFileByPath("Kanji");
		if (!folder) throw new Error("missing folder");

		await app.vault.rename(folder, "漢字");

		expect(index.byKind("kanji").map((s) => s.path).sort()).toEqual(["漢字/k000.md", "漢字/k001.md", "漢字/k002.md"]);
	});

	it("drops a note renamed into the template folder or away from markdown", async () => {
		const { app, index } = await ready({ "a.md": noteText([kindTag(R, "kanji")]), "b.md": noteText([kindTag(R, "kanji")]) });

		await createFolders(app, TEMPLATES);
		await app.vault.rename(file(app, "a.md"), `${TEMPLATES}/a.md`);
		await app.vault.rename(file(app, "b.md"), "b.txt");

		expect(count(index)).toBe(0);
		expect(index.get(`${TEMPLATES}/a.md`)).toBeUndefined();
	});

	it("indexes a note created after the build", async () => {
		const { app, index } = await ready({});

		await createFolders(app, "New");
		await app.vault.create("New/k.md", noteText([kindTag(R, "kanji")]));

		expect(index.get("New/k.md")?.kind).toBe("kanji");
	});

	it("ignores a note created in the template folder", async () => {
		const { app, index } = await ready({});

		await createFolders(app, TEMPLATES);
		await app.vault.create(`${TEMPLATES}/kanji.md`, noteText([kindTag(R, "kanji")]));

		expect(index.get(`${TEMPLATES}/kanji.md`)).toBeUndefined();
	});
});

describe("VaultIndexService change events", () => {
	it("AC-13.1: a view subscribed to a chapter learns of a note added to it", async () => {
		const chapter = chapterTag(R, "MSA1C01");
		const app = makeApp({ files: { "v.md": noteText([vocabTag(R, "noun")]), "w.md": noteText([vocabTag(R, "noun")]) } });
		const index = service(app);
		await built(index);
		const changes: IndexChange[] = [];
		index.subscribe({ tags: [chapter] }, (c) => changes.push(c));

		await app.vault.modify(file(app, "v.md"), noteText([vocabTag(R, "noun"), chapter]));
		await app.vault.modify(file(app, "w.md"), noteText([vocabTag(R, "verb")]));
		await vi.advanceTimersByTimeAsync(250);

		expect(changes).toHaveLength(1);
		expect(changes[0]?.changed.map((c) => c.new.path)).toEqual(["v.md"]);
		expect(index.byTag(chapter).map((s) => s.path)).toEqual(["v.md"]);
	});

	it("waits 250 ms and merges a burst of 500 changes into one event", async () => {
		const app = makeApp({ files: { "a.md": noteText([kindTag(R, "kanji")]) } });
		const index = service(app);
		await built(index);
		const changes: IndexChange[] = [];
		index.subscribe({}, (c) => changes.push(c));

		for (let i = 0; i < 500; i++) await app.vault.modify(file(app, "a.md"), noteText([kindTag(R, "kanji")], `reading: r${i}\n`));
		await vi.advanceTimersByTimeAsync(249);
		expect(changes).toEqual([]);
		await vi.advanceTimersByTimeAsync(1);

		expect(changes).toHaveLength(1);
		expect(changes[0]?.changed).toHaveLength(1);
		expect(changes[0]?.changed[0]?.new.props).toEqual({ reading: "r499" });
	});

	it("emits nothing when the merged diff is empty", async () => {
		const app = makeApp({ files: { "a.md": noteText([kindTag(R, "kanji")]) } });
		const index = service(app);
		await built(index);
		const changes: IndexChange[] = [];
		index.subscribe({}, (c) => changes.push(c));

		await app.vault.modify(file(app, "a.md"), noteText([kindTag(R, "kanji")], "reading: x\n"));
		await app.vault.modify(file(app, "a.md"), noteText([kindTag(R, "kanji")]));
		await app.vault.modify(file(app, "a.md"), `${noteText([kindTag(R, "kanji")])}more body\n`);
		await vi.runAllTimersAsync();

		expect(changes).toEqual([]);
	});

	it("reports the notes found by the build as added", async () => {
		const app = makeApp({ files: kanjiNotes(3) });
		const index = service(app);
		const changes: IndexChange[] = [];
		index.subscribe({ kinds: ["kanji"] }, (c) => changes.push(c));

		await built(index);

		expect(changes.flatMap((c) => c.added.map((s) => s.path)).sort()).toEqual(["Kanji/k000.md", "Kanji/k001.md", "Kanji/k002.md"]);
	});
});

describe("VaultIndexService unload", () => {
	const EVENTS = [
		["metadataCache", "changed"],
		["metadataCache", "deleted"],
		["metadataCache", "resolved"],
		["vault", "rename"],
		["vault", "create"],
	] as const;

	function listeners(app: App): number[] {
		return EVENTS.map(([source, name]) => app[source]._listenerCount(name));
	}

	it("stops the build within one slice and leaves no timers or listeners", async () => {
		const app = makeApp({ files: kanjiNotes(40) });
		const baseline = listeners(app);
		const index = service(app, { now: steppingClock() });
		await vi.advanceTimersToNextTimerAsync();
		const afterOneSlice = count(index);

		index.unload();
		await vi.runAllTimersAsync();

		expect(afterOneSlice).toBeGreaterThan(0);
		expect(count(index)).toBe(afterOneSlice);
		expect(index.state).toBe("building");
		expect(vi.getTimerCount()).toBe(0);
		expect(listeners(app)).toEqual(baseline);
	});

	it("drops a pending change event", async () => {
		const app = makeApp({ files: { "a.md": noteText([kindTag(R, "kanji")]) } });
		const index = service(app);
		await built(index);
		const changes: IndexChange[] = [];
		index.subscribe({}, (c) => changes.push(c));
		await app.vault.modify(file(app, "a.md"), noteText([kindTag(R, "grammar")]));

		index.unload();
		await vi.runAllTimersAsync();

		expect(changes).toEqual([]);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("never starts a build after an unload before layout-ready", async () => {
		const app = makeApp({ files: kanjiNotes(2), layoutReady: false });
		const index = service(app);

		index.unload();
		app._simulateStartup();
		await vi.runAllTimersAsync();

		expect(count(index)).toBe(0);
	});
});

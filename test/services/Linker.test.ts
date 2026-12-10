/**
 * Linker service against the real index and the behavioural fake (SDD ADR-4,
 * Integration Points): trie from vocab/kanji/grammar titles and aliases,
 * patched per index change, rebuilt time-sliced on reconfigure with an atomic
 * swap, Virtual Linker auto-off, excluded documents and the 500 KB cap.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notice, type App } from "../__mocks__/obsidian";
import { createPluginShim } from "../../src/adapters/PluginShim";
import { scan } from "../../src/core/linker/trie";
import { kindTag, vocabTag } from "../../src/core/schema";
import { defaultData, type Settings } from "../../src/core/settings";
import { Linker, MAX_LINKED_NOTE_BYTES, effectiveLinkerEnabled, type LinkerConfig } from "../../src/services/Linker";
import { VaultIndexService } from "../../src/services/VaultIndexService";
import type { VocabType } from "../../src/core/types";
import { makeApp } from "../helpers/makeApp";

const R = defaultData().settings.tagRoot;
const TEMPLATES = defaultData().settings.folders.templates;

function note(kind: "vocab" | "kanji" | "grammar" | "note", aliases: string[] = []): string {
	const tag = kind === "vocab" ? vocabTag(R, "verb") : kindTag(R, kind);
	return `---\ntags: [${JSON.stringify(tag)}]\naliases: [${aliases.map((a) => JSON.stringify(a)).join(", ")}]\n---\nBody\n`;
}

interface Harness {
	app: App;
	settings: Settings;
	index: VaultIndexService;
	linker: Linker;
	/** From now on every clock reading advances 1 ms, so each rebuild slice holds a few notes. */
	slowClock(): void;
}

function setup(files: Record<string, string>, options: { virtualLinker?: boolean; enabled?: boolean | null; excluded?: string[]; tagRoot?: string; debounceMs?: number } = {}): Harness {
	const app = makeApp({ files, plugins: { virtualLinker: options.virtualLinker ?? false } });
	const settings = defaultData().settings;
	settings.linker.enabled = options.enabled === undefined ? null : options.enabled;
	settings.linker.excludedFolders = options.excluded ?? [];
	if (options.tagRoot !== undefined) settings.tagRoot = options.tagRoot;
	const index = new VaultIndexService(app as never, { settings, propWhitelist: [], debounceMs: options.debounceMs ?? 0 });
	index.load();
	let stepping = false;
	let t = 0;
	const now = (): number => (stepping ? t++ : t);
	const linker = new Linker({ index, shim: createPluginShim(app as never), settings: () => settings, now });
	linker.load();
	return { app, settings, index, linker, slowClock: () => (stepping = true) };
}

async function settle(): Promise<void> {
	await vi.runAllTimersAsync();
}

function targets(linker: Linker, text: string): string[] {
	return scan(text, linker.trie).map((m) => m.target);
}

function file(app: App, path: string) {
	const f = app.vault.getFileByPath(path);
	if (!f) throw new Error(`missing ${path}`);
	return f;
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("Linker initial build", () => {
	it("holds vocab, kanji and grammar titles and aliases once the index is ready, other kinds absent", async () => {
		const { linker } = setup({
			"Vocab/食べる.md": note("vocab", ["たべる"]),
			"Kanji/水.md": note("kanji"),
			"Grammar/ながら.md": note("grammar", ["while"]),
			"Notes/日記.md": note("note"),
			"Plain/猫.md": "no frontmatter\n",
		});
		expect(linker.trie.keyCount).toBe(0);

		await settle();

		expect(targets(linker, "食べる たべる 水 ながら while 日記 猫")).toEqual([
			"Vocab/食べる.md",
			"Vocab/食べる.md",
			"Kanji/水.md",
			"Grammar/ながら.md",
			"Grammar/ながら.md",
		]);
		expect(linker.rebuildCount).toBe(1);
	});

	it("never builds when unloaded before the index is ready", async () => {
		const { linker } = setup({ "Kanji/水.md": note("kanji") });
		linker.unload();
		await settle();
		expect(linker.rebuildCount).toBe(0);
		expect(linker.trie.keyCount).toBe(0);
	});
});

describe("Linker patches the trie from index changes (no rebuild)", () => {
	it("adds, changes aliases, renames and removes notes in place", async () => {
		const { app, linker } = setup({ "Kanji/水.md": note("kanji") });
		await settle();
		const trie = linker.trie;
		const seen: LinkerConfig[] = [];
		linker.onChange((c) => seen.push(c));

		await app.vault.create("Kanji/火.md", note("kanji", ["ひ"]));
		await settle();
		expect(targets(linker, "火 ひ")).toEqual(["Kanji/火.md", "Kanji/火.md"]);

		await app.vault.modify(file(app, "Kanji/火.md"), note("kanji", ["か"]));
		await settle();
		expect(targets(linker, "ひ か")).toEqual(["Kanji/火.md"]);

		await app.vault.rename(file(app, "Kanji/火.md"), "Kanji/炎.md");
		await settle();
		expect(targets(linker, "火 炎 か")).toEqual(["Kanji/炎.md", "Kanji/炎.md"]);

		await app.vault.delete(file(app, "Kanji/炎.md"));
		await settle();
		expect(targets(linker, "炎 か")).toEqual([]);

		expect(linker.trie).toBe(trie);
		expect(linker.rebuildCount).toBe(1);
		expect(seen.length).toBeGreaterThanOrEqual(4);
		expect(seen.every((c) => c.trie === trie)).toBe(true);
	});

	it("keeps a note deleted and re-created at the same path inside one index window", async () => {
		const { app, linker } = setup({ "Kanji/水.md": note("kanji", ["みず"]) }, { debounceMs: 250 });
		await settle();
		expect(targets(linker, "水 みず")).toEqual(["Kanji/水.md", "Kanji/水.md"]);
		const seen: LinkerConfig[] = [];
		linker.onChange((c) => seen.push(c));

		await app.vault.delete(file(app, "Kanji/水.md"));
		await app.vault.create("Kanji/水.md", note("kanji", ["みず"]));
		await settle();

		expect(targets(linker, "水 みず")).toEqual(["Kanji/水.md", "Kanji/水.md"]);
		expect(seen).toHaveLength(1);
	});

	it("drops a note whose kind changes away from vocab/kanji/grammar", async () => {
		const { app, linker } = setup({ "Kanji/水.md": note("kanji") });
		await settle();

		await app.vault.modify(file(app, "Kanji/水.md"), note("note"));
		await settle();

		expect(targets(linker, "水")).toEqual([]);
	});

	it("drops a target moved into an excluded folder", async () => {
		const { app, linker } = setup({ "Kanji/水.md": note("kanji"), "Archive/x.md": "x\n" }, { excluded: ["Archive"] });
		await settle();

		await app.vault.rename(file(app, "Kanji/水.md"), "Archive/水.md");
		await settle();

		expect(targets(linker, "水")).toEqual([]);
	});

	it("does not notify for changes that touch neither path, kind nor aliases", async () => {
		const { app, linker } = setup({ "Kanji/水.md": note("kanji") });
		await settle();
		const seen = vi.fn();
		linker.onChange(seen);

		await app.vault.modify(file(app, "Kanji/水.md"), `${note("kanji")}More body\n`);
		await settle();

		expect(seen).not.toHaveBeenCalled();
	});
});

describe("Linker reconfigure", () => {
	it("rebuilds time-sliced into a new trie and serves the old one until the swap", async () => {
		const files: Record<string, string> = {};
		for (let i = 0; i < 50; i++) files[`Kanji/k${i}.md`] = note("kanji");
		const { linker, settings, slowClock } = setup(files);
		await settle();
		const old = linker.trie;
		slowClock();
		const seen: LinkerConfig[] = [];
		linker.onChange((c) => seen.push(c));

		settings.linker.excludedFolders = ["Kanji"];
		const done = linker.reconfigure();
		await vi.advanceTimersToNextTimerAsync();

		expect(linker.rebuilding).toBe(true);
		expect(linker.trie).toBe(old);
		expect(targets(linker, "k1")).toEqual(["Kanji/k1.md"]);

		await settle();
		await done;
		expect(linker.rebuilding).toBe(false);
		expect(linker.trie).not.toBe(old);
		expect(linker.trie.keyCount).toBe(0);
		expect(linker.rebuildCount).toBe(2);
		expect(seen).toHaveLength(1);
		expect(seen[0]!.trie).toBe(linker.trie);
	});

	it("applies index changes during a rebuild to the trie being built", async () => {
		const files: Record<string, string> = {};
		for (let i = 0; i < 30; i++) files[`Kanji/k${String(i).padStart(2, "0")}.md`] = note("kanji");
		const { app, linker, slowClock } = setup(files);
		await settle();
		slowClock();

		const done = linker.reconfigure();
		await app.vault.create("Kanji/new.md", note("kanji"));
		await app.vault.delete(file(app, "Kanji/k29.md"));
		await settle();
		await done;

		expect(targets(linker, "new k29 k00")).toEqual(["Kanji/new.md", "Kanji/k00.md"]);
	});

	it("a second reconfigure supersedes the first", async () => {
		const { linker, settings } = setup({ "Kanji/水.md": note("kanji") });
		await settle();

		settings.linker.excludedFolders = ["Kanji"];
		const first = linker.reconfigure();
		settings.linker.excludedFolders = [];
		const second = linker.reconfigure();
		await settle();
		await Promise.all([first, second]);

		expect(linker.rebuildCount).toBe(2);
		expect(targets(linker, "水")).toEqual(["Kanji/水.md"]);
	});

	it("unload during a rebuild stops it within one slice and leaves no timers or listeners", async () => {
		const files: Record<string, string> = {};
		for (let i = 0; i < 50; i++) files[`Kanji/k${i}.md`] = note("kanji");
		const { app, linker, index, slowClock } = setup(files);
		await settle();
		slowClock();
		const old = linker.trie;
		const seen = vi.fn();
		linker.onChange(seen);

		const done = linker.reconfigure();
		await vi.advanceTimersToNextTimerAsync();
		linker.unload();
		index.unload();
		await done;

		expect(vi.getTimerCount()).toBe(0);
		expect(linker.trie).toBe(old);
		expect(linker.rebuildCount).toBe(1);
		await app.vault.create("Kanji/later.md", note("kanji"));
		await settle();
		expect(seen).not.toHaveBeenCalled();
	});
});

describe("Linker enabled (AC-10.5, AC-10.6)", () => {
	it.each([
		{ enabled: null, virtualLinker: false, on: true },
		{ enabled: null, virtualLinker: true, on: false },
		{ enabled: true, virtualLinker: true, on: true },
		{ enabled: false, virtualLinker: false, on: false },
	])("AC-10.6 enabled=$enabled with Virtual Linker=$virtualLinker → on=$on", async ({ enabled, virtualLinker, on }) => {
		const { linker } = setup({ "Kanji/水.md": note("kanji") }, { enabled, virtualLinker });
		await settle();

		expect(linker.enabled).toBe(on);
		expect(linker.config.enabled).toBe(on);
		expect(linker.shouldLink("Notes/a.md", 10)).toEqual(on ? { link: true } : { link: false, reason: "disabled" });
	});

	it("AC-10.5 turning linking off and on again takes effect on reconfigure", async () => {
		const { linker, settings } = setup({ "Kanji/水.md": note("kanji") }, { enabled: true });
		await settle();

		settings.linker.enabled = false;
		await Promise.all([linker.reconfigure(), settle()]);
		expect(linker.enabled).toBe(false);
		expect(linker.trie.keyCount).toBe(0);

		settings.linker.enabled = true;
		await Promise.all([linker.reconfigure(), settle()]);
		expect(linker.enabled).toBe(true);
		expect(targets(linker, "水")).toEqual(["Kanji/水.md"]);
	});

	it("ignores index changes while off", async () => {
		const { app, linker } = setup({ "Kanji/土.md": note("kanji") }, { enabled: false });
		await settle();

		await app.vault.create("Kanji/水.md", note("kanji"));
		await settle();

		expect(linker.trie.keyCount).toBe(0);
	});

	it("effectiveLinkerEnabled follows the stored choice, else off while Virtual Linker is enabled", () => {
		const app = makeApp({ plugins: { virtualLinker: true } });
		const shim = createPluginShim(app as never);
		expect(effectiveLinkerEnabled({ ...defaultData().settings.linker, enabled: null }, shim)).toBe(false);
		expect(effectiveLinkerEnabled({ ...defaultData().settings.linker, enabled: true }, shim)).toBe(true);
	});
});

describe("Linker excluded folders, templates and *.new.md (AC-10.5)", () => {
	const files = {
		"Kanji/水.md": note("kanji"),
		"Archive/Kanji/火.md": note("kanji"),
		[`${TEMPLATES}/kanji.md`]: note("kanji"),
		"Kanji/土.new.md": note("kanji"),
	};

	it("AC-10.5 never makes excluded, template or *.new.md notes targets", async () => {
		const { linker } = setup(files, { excluded: ["Archive/"] });
		await settle();

		expect(targets(linker, "水 火 kanji 土.new 土")).toEqual(["Kanji/水.md"]);
	});

	it("AC-10.5 never links documents in excluded folders, the templates folder or *.new.md", async () => {
		const { linker } = setup(files, { excluded: ["Archive"] });
		await settle();

		expect(linker.shouldLink("Archive/Kanji/火.md", 10)).toEqual({ link: false, reason: "excluded" });
		expect(linker.shouldLink("Archive/deep/x.md", 10)).toEqual({ link: false, reason: "excluded" });
		expect(linker.shouldLink(`${TEMPLATES}/kanji.md`, 10)).toEqual({ link: false, reason: "excluded" });
		expect(linker.shouldLink("Kanji/土.new.md", 10)).toEqual({ link: false, reason: "excluded" });
		expect(linker.shouldLink("Archived.md", 10)).toEqual({ link: true });
		expect(linker.shouldLink("Kanji/水.md", 10)).toEqual({ link: true });
	});

	// SDD AC-7.3 (spec 005).
	it("lists only the owner outside the excluded folders for a key two notes share", async () => {
		const { linker } = setup(
			{ "Vocab/さん.md": note("vocab"), "Archive/Vocab/敬称.md": note("vocab", ["さん"]) },
			{ excluded: ["Archive/"] },
		);
		await settle();

		const [match] = scan("さん", linker.trie);
		expect(match?.targets.map((t) => t.path)).toEqual(["Vocab/さん.md"]);
	});

	it("an empty excluded folder entry excludes nothing", async () => {
		const { linker } = setup(files, { excluded: [""] });
		await settle();

		expect(linker.shouldLink("Kanji/水.md", 10)).toEqual({ link: true });
	});
});

describe("Linker note size cap", () => {
	it("does not link a note above 500 KB and says why", async () => {
		const { linker } = setup({});
		await settle();

		expect(MAX_LINKED_NOTE_BYTES).toBe(500 * 1024);
		expect(linker.shouldLink("Notes/big.md", MAX_LINKED_NOTE_BYTES)).toEqual({ link: true });
		expect(linker.shouldLink("Notes/big.md", MAX_LINKED_NOTE_BYTES + 1)).toEqual({ link: false, reason: "too-large" });
	});
});

describe("Linker too-large notice", () => {
	const TOO_LARGE = "Automatic links are off for this note because it is larger than 500 KB.";
	const notices = (): string[] => Notice._instances.map((n) => n.message);

	it("shows one notice per too-large note and session", async () => {
		const { linker } = setup({});
		await settle();

		linker.shouldLink("Notes/big.md", MAX_LINKED_NOTE_BYTES + 1);
		expect(notices()).toEqual([TOO_LARGE]);
		linker.shouldLink("Notes/big.md", MAX_LINKED_NOTE_BYTES + 1);
		expect(notices()).toEqual([TOO_LARGE]);
		linker.shouldLink("Notes/other.md", MAX_LINKED_NOTE_BYTES + 1);
		expect(notices()).toEqual([TOO_LARGE, TOO_LARGE]);
		linker.shouldLink("Notes/small.md", MAX_LINKED_NOTE_BYTES);
		expect(notices()).toHaveLength(2);
	});

	it("shows no notice for a too-large note that is disabled or excluded", async () => {
		const off = setup({}, { enabled: false });
		const excluded = setup({}, { excluded: ["Archive"] });
		await settle();

		expect(off.linker.shouldLink("Notes/big.md", MAX_LINKED_NOTE_BYTES + 1)).toEqual({ link: false, reason: "disabled" });
		expect(excluded.linker.shouldLink("Archive/big.md", MAX_LINKED_NOTE_BYTES + 1)).toEqual({ link: false, reason: "excluded" });
		expect(notices()).toEqual([]);
	});

	it("shows the notice again in a new session after unload", async () => {
		const first = setup({});
		await settle();
		first.linker.shouldLink("Notes/big.md", MAX_LINKED_NOTE_BYTES + 1);
		first.linker.unload();

		const second = new Linker({ index: first.index, shim: createPluginShim(first.app as never), settings: () => first.settings });
		second.load();
		second.shouldLink("Notes/big.md", MAX_LINKED_NOTE_BYTES + 1);
		expect(notices()).toEqual([TOO_LARGE, TOO_LARGE]);
		second.unload();
	});
});

// Spec 005 (#46): kind order on rebuild (SDD AC-1.4), display options without rebuild (SDD AC-6.3).
describe("Linker kind order and display options", () => {
	const shared = { "Vocab/水.md": note("vocab"), "Kanji/水.md": note("kanji") };

	function primary(linker: Linker, text: string): string[] {
		return scan(text, linker.trie).map((m) => m.targets.map((t) => t.path).join(" > "));
	}

	it("builds the trie with the configured kind order", async () => {
		const { linker, settings } = setup(shared);
		settings.linker.kindOrder = ["kanji", "vocab", "grammar"];
		await settle();

		expect(primary(linker, "水")).toEqual(["Kanji/水.md > Vocab/水.md"]);
	});

	it("ranks by the new kind order after reconfigure", async () => {
		const { linker, settings } = setup(shared);
		await settle();
		expect(primary(linker, "水")).toEqual(["Vocab/水.md > Kanji/水.md"]);

		settings.linker.kindOrder = ["kanji", "grammar", "vocab"];
		await Promise.all([linker.reconfigure(), settle()]);

		expect(primary(linker, "水")).toEqual(["Kanji/水.md > Vocab/水.md"]);
		expect(linker.rebuildCount).toBe(2);
	});

	it("starts with the stored display options", async () => {
		const { linker } = setup(shared);
		expect(linker.config.display).toMatchObject({ numberedTargets: false });
	});

	it("refreshDisplay publishes the new display options without rebuilding", async () => {
		const { linker, settings } = setup(shared);
		await settle();
		const before = linker.config;
		const seen: LinkerConfig[] = [];
		linker.onChange((c) => seen.push(c));

		settings.linker.numberedTargets = true;
		linker.refreshDisplay();

		expect(linker.rebuildCount).toBe(1);
		expect(linker.rebuilding).toBe(false);
		expect(seen).toHaveLength(1);
		expect(seen[0]).toBe(linker.config);
		expect(linker.config.display).toMatchObject({ numberedTargets: true });
		expect(linker.config.version).toBe(before.version + 1);
		expect(linker.config.trie).toBe(before.trie);
		expect(linker.config.enabled).toBe(before.enabled);
	});

	it("refreshDisplay does nothing when the display options did not change", async () => {
		const { linker } = setup(shared);
		await settle();
		const before = linker.config;
		const seen = vi.fn();
		linker.onChange(seen);

		linker.refreshDisplay();

		expect(seen).not.toHaveBeenCalled();
		expect(linker.config).toBe(before);
	});

	it("a rebuild publishes the current display options too", async () => {
		const { linker, settings } = setup(shared);
		await settle();

		settings.linker.numberedTargets = true;
		await Promise.all([linker.reconfigure(), settle()]);

		expect(linker.config.display).toMatchObject({ numberedTargets: true });
	});
});

// Spec 006: word type resolver, display and publish (SDD Internal API Changes, ADR-1, ADR-4, ADR-5).
describe("Linker word types", () => {
	function vocab(root: string, types: VocabType[], extraTags: string[] = []): string {
		const tags = [...types.map((t) => vocabTag(root, t)), ...extraTags];
		return `---\ntags: [${tags.map((t) => JSON.stringify(t)).join(", ")}]\n---\nBody\n`;
	}

	it("wordTypeOf gives the strict type of an indexed vocab note, null otherwise", async () => {
		const { linker } = setup({
			"Vocab/食べる.md": vocab(R, ["verb"]),
			"Vocab/その他.md": vocab(R, ["other"]),
			"Vocab/二つ.md": vocab(R, ["verb", "noun"]),
			"Kanji/水.md": note("kanji"),
			"Grammar/ながら.md": note("grammar"),
		});
		await settle();
		const { wordTypeOf } = linker.config;

		expect(wordTypeOf("Vocab/食べる.md")).toBe("verb");
		expect(wordTypeOf("Vocab/その他.md")).toBe("other");
		expect(wordTypeOf("Vocab/二つ.md")).toBeNull();
		expect(wordTypeOf("Kanji/水.md")).toBeNull();
		expect(wordTypeOf("Grammar/ながら.md")).toBeNull();
		expect(wordTypeOf("Vocab/unknown.md")).toBeNull();
	});

	it("wordTypeOf reads the live index", async () => {
		const { app, linker } = setup({ "Vocab/食べる.md": vocab(R, ["verb"]) });
		await settle();
		const { wordTypeOf } = linker.config;

		await app.vault.modify(file(app, "Vocab/食べる.md"), vocab(R, ["noun"]));
		await settle();

		expect(wordTypeOf("Vocab/食べる.md")).toBe("noun");
	});

	it("wordTypeOf uses the tag root from settings", async () => {
		const { linker } = setup({ "Vocab/猫.md": vocab("nihongo", ["noun"]) }, { tagRoot: "nihongo" });
		await settle();

		expect(linker.config.wordTypeOf("Vocab/猫.md")).toBe("noun");
	});

	it("the display carries the word type settings", async () => {
		const { linker, settings } = setup({});
		expect(linker.config.display).toEqual({ numberedTargets: false, wordTypes: settings.linker.wordTypes });
	});

	it.each<[string, (s: Settings) => void]>([
		["the master switch", (s) => (s.linker.wordTypes.enabled = false)],
		["a type switch", (s) => (s.linker.wordTypes.noun.enabled = false)],
		["a colour", (s) => (s.linker.wordTypes.verb.color = "#ff0000")],
	])("refreshDisplay publishes when %s changes", async (_, change) => {
		const { linker, settings } = setup({});
		await settle();
		const before = linker.config;
		const seen = vi.fn();
		linker.onChange(seen);

		change(settings);
		linker.refreshDisplay();

		expect(seen).toHaveBeenCalledTimes(1);
		expect(linker.config.display.wordTypes).toEqual(settings.linker.wordTypes);
		expect(linker.config.version).toBe(before.version + 1);
		expect(linker.config.trie).toBe(before.trie);
		expect(linker.rebuildCount).toBe(1);
	});

	it("refreshDisplay does nothing when equal word type settings are a new object", async () => {
		const { linker, settings } = setup({});
		await settle();
		const seen = vi.fn();
		linker.onChange(seen);

		settings.linker.wordTypes = structuredClone(settings.linker.wordTypes);
		linker.refreshDisplay();

		expect(seen).not.toHaveBeenCalled();
	});

	it.each<[string, VocabType[], VocabType[]]>([
		["one type to another", ["verb"], ["noun"]],
		["a type to none", ["verb"], ["verb", "noun"]],
		["none to a type", ["verb", "noun"], ["noun"]],
	])("publishes when a vocab note's word type changes from %s", async (_, from, to) => {
		const { app, linker } = setup({ "Vocab/食べる.md": vocab(R, from) });
		await settle();
		const before = linker.config;
		const seen = vi.fn();
		linker.onChange(seen);

		await app.vault.modify(file(app, "Vocab/食べる.md"), vocab(R, to));
		await settle();

		expect(seen).toHaveBeenCalledTimes(1);
		expect(linker.config.version).toBe(before.version + 1);
		expect(linker.config.trie).toBe(before.trie);
		expect(targets(linker, "食べる")).toEqual(["Vocab/食べる.md"]);
	});

	it("does not publish when only other tags of a vocab note change", async () => {
		const { app, linker } = setup({ "Vocab/食べる.md": vocab(R, ["verb"]) });
		await settle();
		const seen = vi.fn();
		linker.onChange(seen);

		await app.vault.modify(file(app, "Vocab/食べる.md"), vocab(R, ["verb"], ["fukushuu"]));
		await settle();

		expect(seen).not.toHaveBeenCalled();
	});

	it("does not publish when the word type of a vocab note in an excluded folder changes", async () => {
		const { app, linker } = setup({ "Vocab/食べる.md": vocab(R, ["verb"]) }, { excluded: ["Vocab"] });
		await settle();
		const before = linker.config;
		const seen = vi.fn();
		linker.onChange(seen);

		await app.vault.modify(file(app, "Vocab/食べる.md"), vocab(R, ["noun"]));
		await settle();

		expect(seen).not.toHaveBeenCalled();
		expect(linker.config.version).toBe(before.version);
	});
});

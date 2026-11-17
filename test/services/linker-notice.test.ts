/**
 * The 500 KB notice across both renderers (T6.6, decision 2026-11-11 D2): a
 * real `Linker` behind the Live Preview and Reading-view linkers, which share
 * its once-per-note-and-session set.
 */

import { afterEach, describe, expect, it } from "vitest";
import { Notice, Plugin, type MarkdownPostProcessorContext } from "../__mocks__/obsidian";
import { createPluginShim } from "../../src/adapters/PluginShim";
import { defaultData } from "../../src/core/settings";
import { Linker, MAX_LINKED_NOTE_BYTES } from "../../src/services/Linker";
import { registerReadingLinker } from "../../src/services/linker-reading";
import { VaultIndexService } from "../../src/services/VaultIndexService";
import { makeApp } from "../helpers/makeApp";
import { FeedLinker, mountEditor, type Editor } from "./linker-cm6.harness";

const TOO_LARGE = "Automatic links are off for this note because it is larger than 500 KB.";
const BIG = "Diary/Big.md";
const BIG_TEXT = `友達\n${"a".repeat(MAX_LINKED_NOTE_BYTES)}`;

const cleanups: Array<() => void> = [];

afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
	document.body.replaceChildren();
});

const notices = (): string[] => Notice._instances.map((n) => n.message);

function setup() {
	const app = makeApp({ files: { [BIG]: BIG_TEXT } });
	const settings = defaultData().settings;
	const index = new VaultIndexService(app as never, { settings, propWhitelist: [], debounceMs: 0 });
	index.load();
	const linker = new Linker({ index, shim: createPluginShim(app as never), settings: () => settings });
	linker.load();
	const plugin = new Plugin(app, { id: "manabi", name: "Manabi" });
	plugin.load();
	cleanups.push(() => {
		plugin._runCleanup();
		linker.unload();
	});
	/** The harness feed, deciding through the real linker. */
	const feed = new FeedLinker({ "Vocab/友達.md": ["友達"] });
	feed.shouldLink = (path, size) => {
		feed.asked.push([path, size]);
		return linker.shouldLink(path, size);
	};
	return { app, plugin, feed };
}

function liveEditor(feed: FeedLinker): Editor {
	const e = mountEditor({ doc: "友達\n友達\n", path: BIG, size: BIG_TEXT.length, linker: feed });
	cleanups.push(() => e.destroy());
	return e;
}

describe("Linker too-large notice in the renderers", () => {
	it("shows one notice over many Live Preview updates of a too-large note", () => {
		const { feed } = setup();
		const e = liveEditor(feed);
		e.moveCursor(0);
		e.moveCursor(3);
		feed.publish({ "Vocab/友達.md": ["友達"] });

		expect(feed.asked.length).toBeGreaterThan(1);
		expect(e.links()).toEqual([]);
		expect(notices()).toEqual([TOO_LARGE]);
	});

	it("shows one notice when the note is opened in Live Preview and then in the Reading view", async () => {
		const { app, plugin, feed } = setup();
		liveEditor(feed);
		registerReadingLinker(plugin as never, feed);
		const ctx: MarkdownPostProcessorContext = { docId: "doc", sourcePath: BIG, frontmatter: undefined, addChild: () => {}, getSectionInfo: () => null };
		for (let i = 0; i < 2; i++) {
			const section = document.body.createDiv();
			section.createEl("p", { text: "友達" });
			for (const processor of app.postProcessors) await processor(section, ctx);
			expect(section.querySelector("a")).toBeNull();
		}

		expect(notices()).toEqual([TOO_LARGE]);
	});
});

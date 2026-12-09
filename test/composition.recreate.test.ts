/**
 * Composition: a note deleted and re-created at the same path within one
 * index window stays linked (the change reports removed + added).
 */

import { describe, expect, it, vi } from "vitest";
import { scan } from "../src/core/linker/trie";
import { loadPlugin } from "./helpers/pluginEnv";

const PATH = "Vocab/水.md";
const BODY = "---\ntags: [manabi/vocab/noun]\n---\nBody\n";

describe("delete and re-create inside the index window", () => {
	it("keeps the note a link target", async () => {
		const env = await loadPlugin({ files: { [PATH]: BODY } });
		const { linker } = env.services();
		await vi.waitFor(() => {
			if (linker.rebuildCount < 1 || linker.rebuilding) throw new Error("rebuild pending");
		});
		const linked = (): string[] => scan("水", linker.trie).map((m) => m.target);
		expect(linked()).toEqual([PATH]);

		// the startup window has flushed, so the delete starts a window of its own
		await new Promise((r) => setTimeout(r, 400));
		const changes: unknown[] = [];
		env.services().index.subscribe({}, (c) => changes.push({ added: c.added.map((n) => n.path), removed: c.removed.map((n) => n.path) }));
		const file = env.app.vault.getFileByPath(PATH);
		if (!file) throw new Error("missing note");
		await env.app.vault.delete(file);
		await env.app.vault.create(PATH, BODY.replace("noun", "verb"));

		await vi.waitFor(() => expect(env.services().index.get(PATH)).toBeTruthy());
		await new Promise((r) => setTimeout(r, 400));
		expect(changes).toEqual([{ added: [PATH], removed: [PATH] }]);
		expect(linked()).toEqual([PATH]);
	});
});

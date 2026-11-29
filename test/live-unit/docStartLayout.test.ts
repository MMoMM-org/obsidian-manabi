// @vitest-environment jsdom
/**
 * The page snippets that set and restore the docs shots' start layout
 * (spec 004 T1.4), run against a fake `app.workspace`: the home note is
 * found in a deferred tab, the layout is made rather than searched for, and
 * the errors name the main-area leaves. The real Obsidian run is on the Mac.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	homeNoteOpenSnippet,
	keepShowsHomeSnippet,
	recordBaselineSnippet,
	resetWindowSnippet,
	rootLeavesSnippet,
	startLayoutSnippet,
} from "../live/docShots";

interface ViewState {
	type: string;
	state?: { file?: string; mode?: string };
}

interface FakeLeaf {
	id: string;
	view: { file?: { path: string } } | null;
	isDeferred: boolean;
	getViewState(): ViewState;
	setViewState(state: ViewState): Promise<void>;
	openFile(file: { path: string }, opts?: unknown): Promise<void>;
	loadIfDeferred(): Promise<void>;
	detach(): void;
}

type Global = typeof globalThis & { app?: unknown; __mnbDocBaseline?: { ids: string[]; home: ViewState; left: boolean; right: boolean }; __mnbDocKeep?: unknown };
const g = globalThis as Global;

function run<T>(expression: string): T {
	// Indirect eval: the snippet sees only globals, as in the Obsidian window.
	return (0, eval)(expression) as T;
}

/** A workspace of root (main-area) and side leaves; a deferred leaf has its file only in its view state. */
function fakeApp(files: string[]) {
	const roots: FakeLeaf[] = [];
	const side: FakeLeaf[] = [];
	let active: FakeLeaf | null = null;
	let next = 0;
	const leaf = (state: ViewState, deferred = false): FakeLeaf => {
		let current = state;
		const l: FakeLeaf = {
			id: `leaf-${next++}`,
			view: deferred ? null : { file: current.state?.file === undefined ? undefined : { path: current.state.file } },
			isDeferred: deferred,
			getViewState: () => ({ ...current, state: { ...current.state } }),
			setViewState: (s) => {
				current = s;
				if (!l.isDeferred) l.view = { file: s.state?.file === undefined ? undefined : { path: s.state.file } };
				return Promise.resolve();
			},
			openFile: (file) => {
				l.isDeferred = false;
				return l.setViewState({ type: "markdown", state: { file: file.path, mode: "source" } });
			},
			loadIfDeferred: () => {
				l.isDeferred = false;
				return l.setViewState(current);
			},
			detach: () => {
				for (const list of [roots, side]) {
					const i = list.indexOf(l);
					if (i >= 0) list.splice(i, 1);
				}
			},
		};
		return l;
	};
	const workspace = {
		leftSplit: { collapsed: true, collapse() { this.collapsed = true; }, expand() { this.collapsed = false; } },
		rightSplit: { collapsed: false, collapse() { this.collapsed = true; }, expand() { this.collapsed = false; } },
		iterateRootLeaves: (cb: (l: FakeLeaf) => void) => [...roots].forEach(cb),
		iterateAllLeaves: (cb: (l: FakeLeaf) => void) => [...roots, ...side].forEach(cb),
		getLeavesOfType: (type: string) => [...roots, ...side].filter((l) => l.getViewState().type === type),
		getLeaf: () => {
			const l = leaf({ type: "empty" });
			roots.push(l);
			return l;
		},
		setActiveLeaf: (l: FakeLeaf) => {
			active = l;
		},
	};
	const app = {
		workspace,
		vault: { getFileByPath: (p: string) => (files.includes(p) ? { path: p } : null) },
	};
	return {
		app,
		roots,
		side,
		active: () => active,
		addRoot: (state: ViewState, deferred = false) => {
			const l = leaf(state, deferred);
			roots.push(l);
			return l;
		},
		addSide: (state: ViewState) => {
			const l = leaf(state);
			side.push(l);
			return l;
		},
	};
}

const md = (file: string): ViewState => ({ type: "markdown", state: { file, mode: "source" } });
const HOW_TO = "サポート - (Support)/ドキュメント - (Documentation)/How to use Manabi.md";

let fake: ReturnType<typeof fakeApp>;

beforeEach(() => {
	fake = fakeApp(["Manabi.md", HOW_TO]);
	g.app = fake.app;
});

afterEach(() => {
	delete g.app;
	delete g.__mnbDocBaseline;
	delete g.__mnbDocKeep;
});

describe("homeNoteOpenSnippet", () => {
	it("counts the home note in a deferred background tab", () => {
		fake.addRoot(md(HOW_TO));
		fake.addRoot(md("Manabi.md"), true);
		expect(run<boolean>(homeNoteOpenSnippet())).toBe(true);
	});

	it("is false while no tab holds the home note", () => {
		fake.addRoot(md(HOW_TO));
		expect(run<boolean>(homeNoteOpenSnippet())).toBe(false);
	});
});

describe("startLayoutSnippet and recordBaselineSnippet", () => {
	it("keeps one main-area tab with the home note, whichever tab was loaded", async () => {
		const first = fake.addRoot(md(HOW_TO));
		fake.addRoot(md("Manabi.md"), true);
		const nav = fake.addSide({ type: "notebook-navigator" });

		expect(await run<Promise<string | null>>(startLayoutSnippet())).toBeNull();
		expect(fake.roots).toEqual([first]);
		expect(fake.active()).toBe(first);
		expect(run<boolean>(keepShowsHomeSnippet())).toBe(true);

		expect(run<string | null>(recordBaselineSnippet())).toBeNull();
		expect(g.__mnbDocBaseline).toEqual({ ids: [first.id, nav.id], home: md("Manabi.md"), left: true, right: false });
		expect(g.__mnbDocKeep).toBeUndefined();
	});

	it("creates the tab when the main area is empty", async () => {
		expect(await run<Promise<string | null>>(startLayoutSnippet())).toBeNull();
		expect(fake.roots).toHaveLength(1);
		expect(run<boolean>(keepShowsHomeSnippet())).toBe(true);
	});

	it("reports a missing home note instead of opening something else", async () => {
		g.app = fakeApp([HOW_TO]).app;
		expect(await run<Promise<string | null>>(startLayoutSnippet())).toBe("Manabi.md is not in the vault");
	});

	it("refuses to record when the kept leaf left the main area", async () => {
		fake.addRoot(md(HOW_TO));
		await run<Promise<string | null>>(startLayoutSnippet());
		fake.roots[0]?.detach();
		expect(run<string | null>(recordBaselineSnippet())).toBe("the kept leaf left the main area");
	});
});

describe("rootLeavesSnippet", () => {
	it("names each main-area leaf by view type and file, deferred ones included", () => {
		fake.addRoot(md(HOW_TO));
		fake.addRoot(md("Manabi.md"), true);
		fake.addRoot({ type: "empty" });
		fake.addSide({ type: "notebook-navigator" });
		expect(run<string>(rootLeavesSnippet())).toBe(`markdown:${HOW_TO}, markdown:Manabi.md, empty:-`);
	});

	it("says when the main area is empty", () => {
		expect(run<string>(rootLeavesSnippet())).toBe("(none)");
	});
});

describe("resetWindowSnippet", () => {
	it("returns to the recorded tab and sidebars and loads a deferred tab", async () => {
		fake.addRoot(md(HOW_TO));
		fake.addSide({ type: "notebook-navigator" });
		await run<Promise<string | null>>(startLayoutSnippet());
		run<string | null>(recordBaselineSnippet());
		const keep = fake.roots[0] as FakeLeaf;
		await keep.setViewState(md(HOW_TO));
		keep.isDeferred = true;
		keep.view = null;
		fake.addRoot(md(HOW_TO));
		fake.app.workspace.leftSplit.expand();

		await run<Promise<boolean>>(resetWindowSnippet());
		expect(fake.roots).toEqual([keep]);
		const shown = (l: FakeLeaf) => l.view?.file?.path;
		expect(shown(keep)).toBe("Manabi.md");
		expect(fake.app.workspace.leftSplit.collapsed).toBe(true);
	});

	it("throws when the start layout was never recorded", async () => {
		await expect(run<Promise<boolean>>(resetWindowSnippet())).rejects.toThrow("prepareDocWindow did not run");
	});
});

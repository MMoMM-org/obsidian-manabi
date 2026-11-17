/**
 * Self-test of views, leaves and markdown processors in the mock (research
 * §6.1). Encodes two SDD gotchas: deferred leaves hold a placeholder view, and
 * MarkdownRenderChilds unload on every section re-render.
 */

import { describe, expect, it } from "vitest";
import {
	App,
	ItemView,
	MarkdownRenderChild,
	MarkdownRenderer,
	Plugin,
	renderCodeBlock,
	type WorkspaceLeaf,
} from "../__mocks__/obsidian";

class CountingView extends ItemView {
	opened = 0;
	closed = 0;
	state: Record<string, unknown> = {};
	getViewType(): string {
		return "counting";
	}
	getDisplayText(): string {
		return "Counting";
	}
	async onOpen(): Promise<void> {
		this.opened++;
		this.contentEl.createDiv({ text: "hello" });
	}
	async onClose(): Promise<void> {
		this.closed++;
	}
	getState(): Record<string, unknown> {
		return this.state;
	}
	async setState(state: unknown): Promise<void> {
		this.state = state as Record<string, unknown>;
	}
}

function setup(): { app: App; plugin: Plugin } {
	const app = new App();
	const plugin = new Plugin(app);
	plugin.registerView("counting", (leaf: WorkspaceLeaf) => new CountingView(leaf));
	return { app, plugin };
}

describe("ItemView in a WorkspaceLeaf", () => {
	it("setViewState builds the registered view, opens it and stores its state", async () => {
		const { app } = setup();
		const leaf = app.workspace.getLeaf(true);

		await leaf.setViewState({ type: "counting", state: { word: "食べる" } });

		const view = leaf.view as CountingView;
		expect(view).toBeInstanceOf(CountingView);
		expect(view.leaf).toBe(leaf);
		expect(view.app).toBe(app);
		expect(view.opened).toBe(1);
		expect(view.contentEl.textContent).toBe("hello");
		expect(view.containerEl.contains(view.contentEl)).toBe(true);
		expect(leaf.getViewState()).toEqual({ type: "counting", state: { word: "食べる" } });
		expect(view.navigation).toBe(true);
		expect(view.getIcon()).toBe(view.icon);
	});

	it("an empty leaf reports the empty view type", () => {
		const { app } = setup();

		expect(app.workspace.getLeaf(true).getViewState()).toEqual({ type: "empty", state: {} });
	});

	it("replacing the view state closes the previous view", async () => {
		const { app } = setup();
		const leaf = app.workspace.getLeaf(true);
		await leaf.setViewState({ type: "counting" });
		const first = leaf.view as CountingView;

		await leaf.setViewState({ type: "empty" });

		expect(first.closed).toBe(1);
	});

	it("detach closes the view and runs its registered cleanup", async () => {
		const { app } = setup();
		const leaf = app.workspace.getLeaf(true);
		await leaf.setViewState({ type: "counting" });
		const view = leaf.view as CountingView;
		let cleaned = false;
		view.register(() => {
			cleaned = true;
		});

		leaf.detach();
		await Promise.resolve();

		expect(view.closed).toBe(1);
		expect(cleaned).toBe(true);
		expect(app.workspace.getLeavesOfType("counting")).toEqual([]);
	});

	it("a deferred leaf holds a placeholder view until loadIfDeferred", async () => {
		const { app } = setup();
		const leaf = app.workspace.getLeaf(true);
		leaf._setDeferred(true);

		await leaf.setViewState({ type: "counting" });

		expect(leaf.isDeferred).toBe(true);
		expect(leaf.view).not.toBeInstanceOf(CountingView);
		expect(leaf.view.getViewType()).toBe("counting");
		await leaf.loadIfDeferred();
		expect(leaf.isDeferred).toBe(false);
		expect(leaf.view).toBeInstanceOf(CountingView);
	});

	it("an unregistered view type is rejected", async () => {
		const { app } = setup();

		await expect(app.workspace.getLeaf(true).setViewState({ type: "unknown" })).rejects.toThrow(/unknown/);
	});
});

describe("markdown code-block processors", () => {
	it("records registrations and runs the handler with a context", async () => {
		const { app, plugin } = setup();
		const seen: unknown[] = [];
		plugin.registerMarkdownCodeBlockProcessor("manabi", (source: string, el: HTMLElement, ctx: { sourcePath: string }) => {
			seen.push([source, ctx.sourcePath]);
			el.createSpan({ text: source.toUpperCase() });
		});

		const block = await renderCodeBlock(app, "manabi", "kanji", { sourcePath: "a.md" });

		expect(app.codeBlockProcessors.has("manabi")).toBe(true);
		expect(seen).toEqual([["kanji", "a.md"]]);
		expect(block.el.textContent).toBe("KANJI");
	});

	it("loads render children added via ctx and unloads them on re-render", async () => {
		const { app, plugin } = setup();
		const log: string[] = [];
		class Child extends MarkdownRenderChild {
			onload(): void {
				log.push("load");
			}
			onunload(): void {
				log.push("unload");
			}
		}
		plugin.registerMarkdownCodeBlockProcessor("manabi", (_s: string, el: HTMLElement, ctx: { addChild(c: MarkdownRenderChild): void }) => {
			ctx.addChild(new Child(el));
		});

		const block = await renderCodeBlock(app, "manabi", "");
		await block.rerender();
		block.unload();

		expect(log).toEqual(["load", "unload", "load", "unload"]);
	});

	it("unregisters the processor when the plugin unloads", async () => {
		const { app, plugin } = setup();
		plugin.registerMarkdownCodeBlockProcessor("manabi", () => {});

		plugin._runCleanup();

		expect(app.codeBlockProcessors.has("manabi")).toBe(false);
		await expect(renderCodeBlock(app, "manabi", "")).rejects.toThrow(/no processor/i);
	});

	it("MarkdownRenderChild keeps its container element", () => {
		const el = document.createElement("div");

		expect(new MarkdownRenderChild(el).containerEl).toBe(el);
	});
});

describe("MarkdownRenderer.render", () => {
	it("renders markdown as inert text and records the call", async () => {
		const { app } = setup();
		const el = document.createElement("div");
		const component = new MarkdownRenderChild(el);

		await MarkdownRenderer.render(app, "<img src=x onerror=alert(1)>", el, "a.md", component);

		expect(el.querySelector("img")).toBeNull();
		expect(el.textContent).toBe("<img src=x onerror=alert(1)>");
		expect(MarkdownRenderer._calls).toEqual([{ markdown: "<img src=x onerror=alert(1)>", sourcePath: "a.md" }]);
	});
});

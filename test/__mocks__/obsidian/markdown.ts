/**
 * MarkdownRenderChild, MarkdownRenderer and a code-block runner.
 *
 * `renderCodeBlock` emulates Obsidian rendering one fenced block: it runs the
 * registered processor with a context whose `addChild` loads children into a
 * section component; `rerender()` unloads them first, as Obsidian does on
 * every section re-render (SDD gotcha: subscriptions must be idempotent).
 * Note: `ctx.frontmatter` is whatever the test passes — read
 * `metadataCache.getFileCache` in production code (stale in Live Preview).
 */

import { Component } from "./component";
import { makeObsidianEl } from "./dom";

export class MarkdownRenderChild extends Component {
	containerEl: HTMLElement;

	constructor(containerEl: HTMLElement) {
		super();
		this.containerEl = containerEl;
	}
}

export interface MarkdownPostProcessorContext {
	docId: string;
	sourcePath: string;
	frontmatter: unknown;
	addChild(child: MarkdownRenderChild): void;
	getSectionInfo(el: HTMLElement): null;
}

export type CodeBlockHandler = (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<unknown> | void;
export type PostProcessor = (el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<unknown> | void;

export interface MarkdownHost {
	codeBlockProcessors: Map<string, CodeBlockHandler>;
}

export class MarkdownRenderer extends MarkdownRenderChild {
	static _calls: Array<{ markdown: string; sourcePath: string }> = [];
	/** The owning component of each call, in call order (lifecycle checks). */
	static _components: Component[] = [];

	/** Renders the markdown as inert text (no HTML parsing) and records the call. */
	static async render(_app: unknown, markdown: string, el: HTMLElement, sourcePath: string, component: Component): Promise<void> {
		MarkdownRenderer._calls.push({ markdown, sourcePath });
		MarkdownRenderer._components.push(component);
		const block = el.ownerDocument.createElement("div");
		block.textContent = markdown;
		el.appendChild(block);
	}

	static async renderMarkdown(markdown: string, el: HTMLElement, sourcePath: string, component: Component): Promise<void> {
		await MarkdownRenderer.render(null, markdown, el, sourcePath, component);
	}
}

export interface RenderedCodeBlock {
	readonly el: HTMLElement;
	readonly ctx: MarkdownPostProcessorContext;
	rerender(): Promise<RenderedCodeBlock>;
	unload(): void;
}

export async function renderCodeBlock(
	app: MarkdownHost,
	language: string,
	source: string,
	options: { sourcePath?: string; frontmatter?: unknown } = {},
): Promise<RenderedCodeBlock> {
	const run = async (): Promise<{ el: HTMLElement; ctx: MarkdownPostProcessorContext; section: Component }> => {
		const handler = app.codeBlockProcessors.get(language);
		if (!handler) throw new Error(`No processor registered for "${language}"`);
		const section = new Component();
		section.load();
		const el = makeObsidianEl("div");
		const ctx: MarkdownPostProcessorContext = {
			docId: "test-doc",
			sourcePath: options.sourcePath ?? "",
			frontmatter: options.frontmatter,
			addChild: (child) => {
				section.addChild(child);
			},
			getSectionInfo: () => null,
		};
		await handler(source, el, ctx);
		return { el, ctx, section };
	};

	let current = await run();
	const block: RenderedCodeBlock = {
		get el() {
			return current.el;
		},
		get ctx() {
			return current.ctx;
		},
		async rerender() {
			current.section.unload();
			current = await run();
			return block;
		},
		unload() {
			current.section.unload();
		},
	};
	return block;
}

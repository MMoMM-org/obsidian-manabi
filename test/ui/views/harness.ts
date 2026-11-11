/**
 * In-note view test setup (T5.4): the real index and form services from
 * `formEnv` (index change window 0 ms), the `manabi-*` blocks registered on a
 * mock plugin as T7.1 will do, and helpers to render a block of a note and to
 * write notes so the fake metadata cache and the index fire real events.
 */

import { Events, Plugin, renderCodeBlock, type RenderedCodeBlock } from "../../__mocks__/obsidian";
import type { ManabiData } from "../../../src/core/settings";
import { formEnv, settle, type FormEnv, type FormEnvOptions } from "../../helpers/formView";
import { createFormActions } from "../../../src/ui/views/formActions";
import { registerCodeBlocks, type ViewDeps } from "../../../src/ui/views/registry";

export interface ViewEnv extends FormEnv {
	deps: ViewDeps;
	/** Paths passed to "Add example sentence". */
	sentences: string[];
	/** How often "Initialize vault" was used. */
	initializeCalls: number;
	/** Sets `initState` and fires the change, as T7.1's wiring does. */
	setInitState(state: ManabiData["initState"]): void;
	render(language: string, sourcePath: string, source?: string, frontmatter?: unknown): Promise<RenderedCodeBlock>;
	/** Creates or replaces a note, then lets the index publish. */
	write(path: string, text: string): Promise<void>;
	remove(path: string): Promise<void>;
}

export const R = "manabi";

/** A note with the given tags and further frontmatter lines. */
export function note(tags: string[], props: Record<string, unknown> = {}, body = "Body\n"): string {
	const lines = [`tags: [${tags.map((t) => JSON.stringify(t)).join(", ")}]`];
	for (const [key, value] of Object.entries(props)) lines.push(`${key}: ${JSON.stringify(value)}`);
	return `---\n${lines.join("\n")}\n---\n${body}`;
}

export interface ViewEnvOptions extends FormEnvOptions {
	/** Default "done". */
	initState?: ManabiData["initState"];
}

export async function viewEnv(opts: ViewEnvOptions = {}): Promise<ViewEnv> {
	const env = await formEnv({ indexDebounceMs: 0, ...opts });
	const sentences: string[] = [];
	const initEvents = new Events();
	let initState: ManabiData["initState"] = opts.initState ?? "done";
	const deps: ViewDeps = {
		app: env.app as never,
		index: env.index,
		settings: () => env.settings,
		actions: createFormActions(env.services, (path) => sentences.push(path)),
		home: {
			initState: () => initState,
			initialize: () => {
				result.initializeCalls += 1;
			},
			onInitStateChange(cb) {
				const ref = initEvents.on("change", cb);
				return () => initEvents.offref(ref);
			},
		},
	};
	const plugin = new Plugin(env.app);
	registerCodeBlocks(plugin as never, deps);
	const { vault } = env.app;
	const result: ViewEnv = {
		...env,
		deps,
		sentences,
		initializeCalls: 0,
		setInitState(state) {
			initState = state;
			initEvents.trigger("change");
		},
		async render(language, sourcePath, source = "", frontmatter) {
			const block = await renderCodeBlock(env.app, language, source, { sourcePath, frontmatter });
			await settle();
			return block;
		},
		async write(path, text) {
			const file = vault.getFileByPath(path);
			if (file) await vault.modify(file, text);
			else {
				const parts = path.split("/").slice(0, -1);
				for (let i = 1; i <= parts.length; i++) {
					const folder = parts.slice(0, i).join("/");
					if (!vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
				}
				await vault.create(path, text);
			}
			await settle();
		},
		async remove(path) {
			const file = vault.getFileByPath(path);
			if (file) await vault.delete(file);
			await settle();
		},
	};
	return result;
}

/** Visible text of the block: its text nodes joined by spaces, whitespace collapsed. */
export function textOf(el: HTMLElement): string {
	const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	const parts: string[] = [];
	for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) parts.push(n.textContent ?? "");
	return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function buttons(el: HTMLElement): string[] {
	return [...el.querySelectorAll("button")].map((b) => b.textContent ?? "");
}

export function button(el: HTMLElement, label: string): HTMLButtonElement {
	const found = [...el.querySelectorAll("button")].find((b) => b.textContent === label);
	if (!found) throw new Error(`no button "${label}" in: ${textOf(el)}`);
	return found;
}

export function links(el: HTMLElement): string[] {
	return [...el.querySelectorAll<HTMLAnchorElement>("a.internal-link")].map((a) => a.textContent ?? "");
}

export { settle };

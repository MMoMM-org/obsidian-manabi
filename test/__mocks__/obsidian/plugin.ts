/**
 * Plugin: a Component whose registrations (commands, views, code-block and
 * post processors, editor extensions, hover link sources, setting tabs,
 * ribbon icons) land in the App's registries and are removed again on
 * unload / `_runCleanup()`.
 * `loadData` / `saveData` and the `add*` methods stay `vi.fn` spies.
 */

import { vi } from "vitest";
import { App, type Command } from "./app";
import { Component } from "./component";
import { makeObsidianEl } from "./dom";
import type { CodeBlockHandler, PostProcessor } from "./markdown";
import type { PluginSettingTab } from "./settings";
import type { ViewCreator } from "./workspace";

export interface PluginManifest {
	id: string;
	name: string;
	version: string;
	[key: string]: unknown;
}

const DEFAULT_MANIFEST: PluginManifest = { id: "test-plugin", name: "Test Plugin", version: "0.0.0" };

export class Plugin extends Component {
	app: App;
	manifest: PluginManifest;

	constructor(app?: App, manifest?: Partial<PluginManifest>) {
		super();
		this.app = app ?? new App();
		this.manifest = { ...DEFAULT_MANIFEST, ...manifest };
	}

	loadData = vi.fn(async (): Promise<unknown> => ({}));
	saveData = vi.fn(async (_data?: unknown) => {});

	addRibbonIcon = vi.fn((icon?: string, title?: string, callback?: (evt: MouseEvent) => unknown) => {
		const el = makeObsidianEl("div");
		el.className = "side-dock-ribbon-action";
		if (icon) el.dataset["icon"] = icon;
		if (title) el.setAttribute("aria-label", title);
		if (callback) el.addEventListener("click", callback);
		this.register(() => el.remove());
		return el;
	});

	addStatusBarItem = vi.fn(() => {
		const el = makeObsidianEl("div");
		this.register(() => el.remove());
		return el;
	});

	addCommand = vi.fn((command: Command): Command => {
		const full = { ...command, id: `${this.manifest.id}:${command.id}` };
		this.app.commands.addCommand(full);
		this.register(() => this.app.commands.removeCommand(full.id));
		return full;
	});

	removeCommand(commandId: string): void {
		this.app.commands.removeCommand(`${this.manifest.id}:${commandId}`);
	}

	addSettingTab = vi.fn((tab: PluginSettingTab) => {
		this.app.setting.addSettingTab(tab);
		tab.update();
		this.register(() => this.app.setting.removeSettingTab(tab));
	});

	registerView(type: string, viewCreator: ViewCreator): void {
		this.app.viewCreators.set(type, viewCreator);
		this.register(() => {
			this.app.workspace.detachLeavesOfType(type);
			this.app.viewCreators.delete(type);
		});
	}

	registerMarkdownCodeBlockProcessor(language: string, handler: CodeBlockHandler, _sortOrder?: number): CodeBlockHandler {
		if (this.app.codeBlockProcessors.has(language)) {
			throw new Error(`A code block processor for "${language}" is already registered`);
		}
		this.app.codeBlockProcessors.set(language, handler);
		this.register(() => this.app.codeBlockProcessors.delete(language));
		return handler;
	}

	registerMarkdownPostProcessor(postProcessor: PostProcessor, _sortOrder?: number): PostProcessor {
		this.app.postProcessors.add(postProcessor);
		this.register(() => this.app.postProcessors.delete(postProcessor));
		return postProcessor;
	}

	registerEditorExtension(extension: unknown): void {
		this.app.editorExtensions.push(extension);
		this.register(() => {
			this.app.editorExtensions = this.app.editorExtensions.filter((e) => e !== extension);
		});
	}

	registerHoverLinkSource(id: string, info: { display: string; defaultMod: boolean }): void {
		this.app.hoverLinkSources.set(id, info);
		this.register(() => this.app.hoverLinkSources.delete(id));
	}

	onUserEnable(): void {}
}

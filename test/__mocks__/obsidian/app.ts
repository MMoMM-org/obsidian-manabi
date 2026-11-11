/**
 * App: one FakeVault shared by MetadataCache, FileManager and Workspace, plus
 * the registries plugins write into (views, code blocks, post processors,
 * editor extensions, commands, setting tabs, community plugins).
 */

import type { Mock } from "vitest";
import { FakeVault } from "../../helpers/fakeVault";
import { FileManager } from "./fileManager";
import type { CodeBlockHandler, PostProcessor } from "./markdown";
import { MetadataCache } from "./metadataCache";
import { Keymap, Scope } from "./misc";
import type { PluginSettingTab } from "./settings";
import { type Editor } from "./editor";
import { MarkdownView, Workspace, type ViewCreator } from "./workspace";

// --- Commands ---

export interface Command {
	id: string;
	name: string;
	icon?: string;
	callback?: () => unknown;
	checkCallback?: (checking: boolean) => boolean | void;
	editorCallback?: (editor: Editor, view: MarkdownView) => unknown;
	editorCheckCallback?: (checking: boolean, editor: Editor, view: MarkdownView) => boolean | void;
	hotkeys?: unknown[];
}

/** `app.commands`; execution checks availability first (check → run). */
export class Commands {
	commands: Record<string, Command> = {};

	constructor(private readonly workspace: Workspace) {}

	addCommand(command: Command): void {
		this.commands[command.id] = command;
	}

	removeCommand(id: string): void {
		delete this.commands[id];
	}

	findCommand(id: string): Command | undefined {
		return this.commands[id];
	}

	listCommands(): Command[] {
		return Object.values(this.commands);
	}

	executeCommandById(id: string): boolean {
		const command = this.commands[id];
		return command ? this.executeCommand(command) : false;
	}

	executeCommand(command: Command): boolean {
		const view = this.workspace.getActiveViewOfType(MarkdownView);
		if (command.editorCheckCallback) {
			if (!view || !command.editorCheckCallback(true, view.editor, view)) return false;
			command.editorCheckCallback(false, view.editor, view);
			return true;
		}
		if (command.editorCallback) {
			if (!view) return false;
			command.editorCallback(view.editor, view);
			return true;
		}
		if (command.checkCallback) {
			if (!command.checkCallback(true)) return false;
			command.checkCallback(false);
			return true;
		}
		if (command.callback) {
			command.callback();
			return true;
		}
		return false;
	}
}

// --- Community plugins ---

export interface TranslateResult {
	status_code: number;
	translation?: string;
	detected_language?: string;
	message?: string;
}

export interface FakeTranslateApi {
	canTranslate: boolean | (() => boolean);
	canDetectLanguage: boolean;
	translate: Mock<(text: string, from?: string, to?: string, options?: unknown) => Promise<TranslateResult>>;
	detect: Mock<(text: string) => Promise<unknown>>;
}

export interface FakeCommunityPlugin {
	manifest: { id: string; name: string; version: string };
	api?: FakeTranslateApi;
	data?: { settings: Record<string, unknown> };
	[key: string]: unknown;
}

/** `app.plugins` (undocumented API; only PluginShim may touch it in src). */
export class PluginRegistry {
	plugins: Record<string, FakeCommunityPlugin> = {};
	enabledPlugins = new Set<string>();

	getPlugin(id: string): FakeCommunityPlugin | null {
		return this.enabledPlugins.has(id) ? (this.plugins[id] ?? null) : null;
	}

	/** Test hook: install a fake community plugin. */
	_install(plugin: FakeCommunityPlugin, enabled = true): void {
		this.plugins[plugin.manifest.id] = plugin;
		if (enabled) this.enabledPlugins.add(plugin.manifest.id);
	}
}

export class SettingRegistry {
	pluginTabs: PluginSettingTab[] = [];
	/** Test hook: what `open` / `openTabById` were asked to show. */
	_opened: { open: boolean; tabId: string | null } = { open: false, tabId: null };

	/** Undocumented: opens the settings window (only PluginShim may call it in src). */
	open(): void {
		this._opened.open = true;
	}

	/** Undocumented: selects a settings tab by plugin id. */
	openTabById(id: string): void {
		this._opened.tabId = id;
	}

	addSettingTab(tab: PluginSettingTab): void {
		this.pluginTabs.push(tab);
	}

	removeSettingTab(tab: PluginSettingTab): void {
		this.pluginTabs = this.pluginTabs.filter((t) => t !== tab);
	}
}

// --- App ---

export class App {
	vault = new FakeVault();
	metadataCache = new MetadataCache(this.vault);
	fileManager = new FileManager(this.vault, this.metadataCache);
	viewCreators = new Map<string, ViewCreator>();
	workspace = new Workspace(this);
	keymap = new Keymap();
	scope = new Scope();
	commands = new Commands(this.workspace);
	plugins = new PluginRegistry();
	setting = new SettingRegistry();
	codeBlockProcessors = new Map<string, CodeBlockHandler>();
	postProcessors = new Set<PostProcessor>();
	editorExtensions: unknown[] = [];
	/** Page-preview hover sources by id (`registerHoverLinkSource`). */
	hoverLinkSources = new Map<string, { display: string; defaultMod: boolean }>();

	/**
	 * Test hook: replay Obsidian's startup — vault `create` for every existing
	 * file (metadata cache stays quiet, as its cache is already warm), one
	 * `resolved`, then layout-ready.
	 */
	_simulateStartup(): void {
		const entries = this.vault.getAllLoadedFiles().filter((f) => f !== this.vault.getRoot());
		entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
		this.metadataCache._quietly(() => {
			for (const entry of entries) this.vault.trigger("create", entry);
		});
		this.metadataCache._triggerResolved();
		this.workspace._setLayoutReady();
	}
}

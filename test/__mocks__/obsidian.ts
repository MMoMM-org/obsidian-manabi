/**
 * Behavioural Obsidian fake for unit and service tests (SDD ADR-14; scope in
 * research §6.1). Aliased as `obsidian` in vitest.config.ts; implementation
 * lives in `./obsidian/*.ts`, the vault in `../helpers/fakeVault.ts`.
 *
 * Highlights:
 * - Real `Events` / `Component` semantics (EventRef, offref, load/unload
 *   ordering, register* cleanup); `_runCleanup()` on every Component.
 * - `App` wires one FakeVault into MetadataCache (frontmatter via `yaml`),
 *   FileManager and Workspace; plugin registrations land in App registries.
 * - Setting + UI components fire real DOM events (`inputEl`, `toggleEl`,
 *   `buttonEl`, `selectEl`); `openSettingTab()` renders declarative tabs.
 * - `requestUrl` (and global fetch, via test/setup) fail the test.
 * - Test hooks are `_`-prefixed (`_runCleanup`, `_setLayoutReady`, …) or
 *   non-Obsidian helpers (`augmentEl`, `renderCodeBlock`, `openSettingTab`,
 *   `resetMockState`, `createMock*`).
 */

import { Menu, Notice } from "./obsidian/ui";
import { MarkdownRenderer } from "./obsidian/markdown";
import { resetPlatform } from "./obsidian/misc";
import { TFile, setNormalizePathNfc } from "./obsidian/files";
import type { CachedMetadata, TagCache } from "./obsidian/metadataCache";

export { Events, type EventRef } from "./obsidian/events";
export { Component } from "./obsidian/component";
export { TAbstractFile, TFile, TFolder, normalizePath, setNormalizePathNfc, type FileStats } from "./obsidian/files";
export { FakeVault as Vault } from "../helpers/fakeVault";
export {
	MetadataCache,
	getAllTags,
	type CachedMetadata,
	type LinkCache,
	type Loc,
	type Pos,
	type TagCache,
} from "./obsidian/metadataCache";
export { FileManager } from "./obsidian/fileManager";
export { parseYaml, stringifyYaml } from "./obsidian/yaml";
export { Editor, editorInfoField, editorLivePreviewField, type EditorPosition, type FakeMarkdownFileInfo } from "./obsidian/editor";
export {
	ItemView,
	MarkdownPreviewView,
	MarkdownView,
	View,
	Workspace,
	WorkspaceLeaf,
	WorkspaceSplit,
	type MarkdownViewModeType,
	type OpenViewState,
	type ViewCreator,
	type ViewState,
} from "./obsidian/workspace";
export {
	MarkdownRenderChild,
	MarkdownRenderer,
	renderCodeBlock,
	type MarkdownPostProcessorContext,
	type RenderedCodeBlock,
} from "./obsidian/markdown";
export { App, Commands, PluginRegistry, type Command, type FakeCommunityPlugin, type FakeTranslateApi } from "./obsidian/app";
export { Plugin, type PluginManifest } from "./obsidian/plugin";
export { PluginSettingTab, openSettingPage, openSettingTab, reorderSettingList } from "./obsidian/settings";
export { AbstractInputSuggest, PopoverSuggest } from "./obsidian/suggest";
export {
	ButtonComponent,
	ColorComponent,
	DropdownComponent,
	ExtraButtonComponent,
	FuzzySuggestModal,
	Menu,
	MenuItem,
	Modal,
	Notice,
	SearchComponent,
	Setting,
	SettingGroup,
	SuggestModal,
	TextAreaComponent,
	TextComponent,
	ToggleComponent,
	type FuzzyMatch,
} from "./obsidian/ui";
export { augmentEl, installDomHelpers, type DomElementInfo } from "./obsidian/dom";
export {
	Keymap,
	Platform,
	Scope,
	debounce,
	requestUrl,
	resetPlatform,
	setIcon,
	type Debouncer,
	type Modifier,
	type PaneType,
} from "./obsidian/misc";

/** Reset writable module state; called after every jsdom test (test/setup/dom.ts). */
export function resetMockState(): void {
	resetPlatform();
	setNormalizePathNfc(true);
	Notice._reset();
	Menu._reset();
	MarkdownRenderer._calls.length = 0;
}

// --- Factories ---

export function createMockTFile(overrides?: Partial<{
	path: string;
	name: string;
	basename: string;
	extension: string;
	stat: Partial<{ ctime: number; mtime: number; size: number }>;
}>): TFile {
	const file = new TFile(overrides?.path);
	if (overrides?.name !== undefined) file.name = overrides.name;
	if (overrides?.basename !== undefined) file.basename = overrides.basename;
	if (overrides?.extension !== undefined) file.extension = overrides.extension;
	if (overrides?.stat) {
		file.stat = {
			ctime: overrides.stat.ctime ?? 1000,
			mtime: overrides.stat.mtime ?? 2000,
			size: overrides.stat.size ?? 100,
		};
	}
	return file;
}

export function createMockCachedMetadata(overrides?: Partial<{
	tags: TagCache[];
	frontmatter: Record<string, unknown>;
}>): CachedMetadata {
	return {
		tags: overrides?.tags ?? [],
		frontmatter: overrides?.frontmatter ?? {},
	};
}

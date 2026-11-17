/**
 * makeApp — one consistently wired fake App (vault, metadata cache, file
 * manager, workspace, plugin registry) seeded for a test, with optional fake
 * community plugins (SDD ADR-13): translate (fevol), Spaced Repetition,
 * Virtual Linker.
 */

import { vi } from "vitest";
import { App, type FakeCommunityPlugin, type FakeTranslateApi } from "../__mocks__/obsidian";
import { recordViolation } from "./guards";

export interface FakeTranslateOptions {
	/** Text → translation; others become `[<to>] <text>`. */
	responses?: Record<string, string>;
	canTranslate?: boolean;
	/** Expose `canTranslate` as a function instead of a property. */
	canTranslateAsFunction?: boolean;
	/** throw: rejects; status: non-200; missing: 200 without translation. */
	fail?: "throw" | "status" | "missing";
	/** Resolve after this many ms (use with fake timers for timeout tests). */
	delayMs?: number;
	enabled?: boolean;
}

export interface FakeSpacedRepetitionOptions {
	settings?: Record<string, unknown>;
	enabled?: boolean;
	[setting: string]: unknown;
}

export interface MakeAppOptions {
	files?: Record<string, string>;
	/** Default true; false starts before layout-ready (see `_simulateStartup`). */
	layoutReady?: boolean;
	plugins?: {
		translate?: FakeTranslateOptions | true;
		spacedRepetition?: FakeSpacedRepetitionOptions | true;
		virtualLinker?: boolean | { enabled?: boolean };
	};
}

export const SR_DEFAULT_SETTINGS: Readonly<Record<string, unknown>> = {
	singleLineCardSeparator: "::",
	singleLineReversedCardSeparator: ":::",
	flashcardTags: ["#flashcards"],
};

export function makeApp(options: MakeAppOptions = {}): App {
	const app = new App();
	if (options.files) app.vault.seed(options.files);
	const { translate, spacedRepetition, virtualLinker } = options.plugins ?? {};
	if (translate) installFake(app, fakeTranslatePlugin(translate === true ? {} : translate), translate === true ? true : translate.enabled);
	if (spacedRepetition) {
		const sr = spacedRepetition === true ? {} : spacedRepetition;
		installFake(app, fakeSpacedRepetitionPlugin(sr), sr.enabled);
	}
	if (virtualLinker) {
		installFake(app, fakeVirtualLinkerPlugin(), virtualLinker === true ? true : virtualLinker.enabled);
	}
	if (options.layoutReady ?? true) app.workspace._setLayoutReady();
	return app;
}

function installFake(app: App, plugin: FakeCommunityPlugin, enabled: boolean | undefined): void {
	app.plugins._install(plugin, enabled ?? true);
}

export function fakeTranslatePlugin(options: FakeTranslateOptions = {}): FakeCommunityPlugin {
	const can = options.canTranslate ?? true;
	const api: FakeTranslateApi = {
		canTranslate: options.canTranslateAsFunction ? () => can : can,
		canDetectLanguage: true,
		translate: vi.fn(async (text: string, _from?: string, to?: string) => {
			if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
			if (options.fail === "throw") throw new Error("Translation service error");
			if (options.fail === "status") return { status_code: 500, message: "Translation failed" };
			if (options.fail === "missing") return { status_code: 200 };
			return { status_code: 200, translation: options.responses?.[text] ?? `[${to ?? "en"}] ${text}` };
		}),
		detect: vi.fn(async (text: string) => {
			recordViolation({ kind: "translate-detect", detail: `translate.detect(${text}) called — never call detect() (DeepL quota)` });
			return { status_code: 200, detected_language: "ja" };
		}),
	};
	return { manifest: { id: "translate", name: "Translate", version: "1.4.9" }, api };
}

export function fakeSpacedRepetitionPlugin(options: FakeSpacedRepetitionOptions = {}): FakeCommunityPlugin {
	const { settings, enabled: _enabled, ...overrides } = options;
	return {
		manifest: { id: "obsidian-spaced-repetition", name: "Spaced Repetition", version: "1.13.0" },
		data: { settings: { ...SR_DEFAULT_SETTINGS, ...settings, ...overrides } },
	};
}

export function fakeVirtualLinkerPlugin(): FakeCommunityPlugin {
	return { manifest: { id: "virtual-linker", name: "Virtual Linker", version: "1.0.0" } };
}

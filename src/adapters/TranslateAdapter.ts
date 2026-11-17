/**
 * TranslateAdapter over fevol's Translate plugin (SDD ADR-13, PRD Feature 8).
 * Runtime path `plugins.translate.api`: `canTranslate` (property or function)
 * and `translate(text, "auto", to)` returning `{ status_code, translation }`.
 * `detect()` is never called (it costs DeepL quota). Anything missing, slow
 * or failing becomes a result value so form creation is never blocked (AC-8.3).
 */

import type { TranslateAdapter, TranslateResult } from "../core/types";
import { isObject, type PluginShim } from "./PluginShim";

export const TRANSLATE_PLUGIN_ID = "translate";
export const TRANSLATE_TIMEOUT_MS = 8000;

type TranslateFn = (text: string, from: string, to: string) => unknown;

interface TranslateApi {
	translate: TranslateFn;
}

const MISSING: TranslateResult = { ok: false, reason: "missing" };
const ERROR: TranslateResult = { ok: false, reason: "error" };
const TIMEOUT: TranslateResult = { ok: false, reason: "timeout" };

export function createTranslateAdapter(shim: PluginShim, timeoutMs = TRANSLATE_TIMEOUT_MS): TranslateAdapter {
	return {
		isAvailable: () => usableApi(shim) !== null,
		translate: async (text, to) => {
			if (text.trim() === "" || to === "") return ERROR;
			const api = usableApi(shim);
			if (api === null) return MISSING;
			return withTimeout(ask(api, text, to), timeoutMs);
		},
	};
}

/** The api while the plugin is enabled, configured and callable, else null. */
function usableApi(shim: PluginShim): TranslateApi | null {
	const plugin = shim.getPlugin(TRANSLATE_PLUGIN_ID);
	if (plugin === null) return null;
	try {
		const api: unknown = (plugin as { api?: unknown }).api;
		if (!isObject(api) || typeof api["translate"] !== "function") return null;
		return canTranslate(api) ? (api as unknown as TranslateApi) : null;
	} catch {
		return null;
	}
}

function canTranslate(api: Record<string, unknown>): boolean {
	const can = api["canTranslate"];
	return typeof can === "function" ? can.call(api) === true : can === true;
}

async function ask(api: TranslateApi, text: string, to: string): Promise<TranslateResult> {
	try {
		return toResult(await api.translate(text, "auto", to));
	} catch {
		return ERROR;
	}
}

/** Only a 2xx reply with a non-blank translation counts. */
function toResult(reply: unknown): TranslateResult {
	if (!isObject(reply)) return ERROR;
	const status = reply["status_code"];
	const translation = reply["translation"];
	if (typeof status !== "number" || status < 200 || status >= 300) return ERROR;
	if (typeof translation !== "string" || translation.trim() === "") return ERROR;
	return { ok: true, value: translation.trim() };
}

/** `answer` never rejects (see `ask`), so a late reply after the timeout is dropped silently. */
function withTimeout(answer: Promise<TranslateResult>, ms: number): Promise<TranslateResult> {
	return new Promise((resolve) => {
		const timer = window.setTimeout(() => resolve(TIMEOUT), ms);
		void answer.then((result) => {
			window.clearTimeout(timer);
			resolve(result);
		});
	});
}

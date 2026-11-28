/**
 * Notebook Navigator in the demo vault (user decision, 2026-11-19; handoff
 * from manabi-privat `2026-11-19-demo-vault-notebook-navigator.md`). The demo
 * ships the author's choices and the vault logo as its navigation banner. The
 * banner is the one the source vault's Notebook Navigator settings name
 * (`vaultProfiles[].navigationBanner`, spec 003 T3.3); the source settings are
 * read for it only, never shipped. Dev-only.
 */

import { nfc } from "../../src/core/text";
import { IMAGE_EXTENSIONS, isImageFile } from "./images";
import { isPlainRelative } from "./safefs";

export const NAVIGATOR_ID = "notebook-navigator";

/** The author's choices (test run of 2026-11-19); everything else stays at the plugin's defaults. */
const USER_SETTINGS = {
	startView: "navigation",
	showTooltips: true,
	dateFormat: "D MMM YYYY",
	timeFormat: "hh:mm",
	showIndentGuides: true,
	showRootFolder: false,
	showTags: false,
	showProperties: false,
	showReleaseNotes: false,
} as const;

/**
 * Notebook Navigator's `data.json`: the author's choices, rainbow folder
 * colours as text colour and, when given, the banner image (a vault path).
 * The plugin fills in every other setting, also inside `navRainbow`, with its
 * defaults (3.5.1: `ensureVaultProfiles`, defaults spread over the stored
 * settings).
 */
export function navigatorSettings(banner: string | null): Record<string, unknown> {
	const profile = { id: "default", name: "", ...(banner === null ? {} : { navigationBanner: banner }), navRainbow: { mode: "foreground" } };
	return { ...USER_SETTINGS, vaultProfile: "default", vaultProfiles: [profile] };
}

/** The banner images a Notebook Navigator `data.json` names. */
export function navigatorBanners(data: unknown): string[] {
	const profiles = typeof data === "object" && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>)["vaultProfiles"] : undefined;
	if (!Array.isArray(profiles)) return [];
	return profiles
		.map((p: unknown) => (typeof p === "object" && p !== null ? (p as Record<string, unknown>)["navigationBanner"] : undefined))
		.filter((b): b is string => typeof b === "string" && b !== "");
}

/**
 * The demo's banner from the source vault's Notebook Navigator settings
 * (`data`, undefined without them) and its image files (`images`): the first
 * banner they name (the first profile's when several profiles name one),
 * spelled as the source vault spells the image; a reason
 * (for the build report) when there is none or the image is missing. Throws
 * on a banner that is no plain vault-relative path to an image file.
 */
export function sourceBanner(data: unknown, images: readonly string[]): { banner: string } | { skipped: string } {
	if (data === undefined) return { skipped: "banner: no Notebook Navigator settings in the source vault" };
	const named = navigatorBanners(data)[0];
	if (named === undefined) return { skipped: "banner: the source vault's Notebook Navigator settings name no banner" };
	if (!isPlainRelative(named)) throw new Error(`Refusing Notebook Navigator banner “${named}”: not a plain vault-relative path`);
	if (!isImageFile(named)) throw new Error(`Refusing Notebook Navigator banner “${named}”: not an image (${IMAGE_EXTENSIONS.join(", ")})`);
	const found = images.find((p) => nfc(p) === nfc(named));
	if (found === undefined) return { skipped: `banner: ${named}, named in the source vault's Notebook Navigator settings, is missing in the source vault` };
	return { banner: found };
}

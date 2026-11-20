/**
 * Notebook Navigator in the demo vault (user decision, 2026-11-19; handoff
 * from manabi-privat `2026-11-19-demo-vault-notebook-navigator.md`). It
 * replaces the vault logo snippet: the logo, a JPEG embedded in
 * `Vault_Japanese_Logo.css` and drawn over an empty folder `0-Vault-Logo`,
 * becomes an image file and Notebook Navigator's navigation banner. The
 * snippet is read for the logo only and never shipped. Dev-only.
 */

export const NAVIGATOR_ID = "notebook-navigator";
/** Read for the logo, never shipped. */
export const LOGO_SNIPPET = "Vault_Japanese_Logo";
/** The empty folder the snippet drew the logo over. */
const LOGO_FOLDER = "0-Vault-Logo";
export const LOGO_IMAGE = "学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/画像 - がぞう (Images)/Vault Logo.jpg";

const LOGO_RULE = new RegExp(`div\\[data-path="${LOGO_FOLDER}"\\]\\s*\\{[^}]*?url\\("data:image/jpeg;base64,([A-Za-z0-9+/=]+)"\\)`);

/** The logo JPEG of the snippet's `0-Vault-Logo` rule; throws without one. */
export function logoImage(css: string): Uint8Array {
	const base64 = LOGO_RULE.exec(css)?.[1];
	if (base64 === undefined) throw new Error(`${LOGO_SNIPPET}.css has no JPEG logo for ${LOGO_FOLDER}`);
	const bytes = Buffer.from(base64, "base64");
	if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error(`${LOGO_SNIPPET}.css: the logo is not a JPEG`);
	return new Uint8Array(bytes);
}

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

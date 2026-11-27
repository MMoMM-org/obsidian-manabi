/** Notebook Navigator's settings and the banner from the source vault's settings (scripts/demo-vault/navigator.ts). */

import { describe, expect, it } from "vitest";
import { navigatorBanners, navigatorSettings, sourceBanner } from "../../../scripts/demo-vault/navigator";
import { settingsFindings } from "../../../scripts/demo-vault/config";

const LOGO = "Media/Images/Vault Logo.jpg";
const settings = (banner: string): unknown => ({ showTags: true, vaultProfiles: [{ id: "default", name: "Default", navigationBanner: banner }] });

describe("sourceBanner", () => {
	it("takes the banner the source vault's Notebook Navigator settings name when the image exists", () => {
		expect(sourceBanner(settings(LOGO), [LOGO, "Media/x.png"])).toEqual({ banner: LOGO });
	});

	it("uses the source vault's spelling of the image path (Unicode form)", () => {
		const nfd = "Media/画像 - がぞう (Images)/Vault Logo.jpg".normalize("NFD");
		expect(sourceBanner(settings(nfd.normalize("NFC")), [nfd])).toEqual({ banner: nfd });
	});

	it("ships no banner, saying why, without settings, without a banner or when the image is missing", () => {
		expect(sourceBanner(undefined, [LOGO])).toEqual({ skipped: "banner: no Notebook Navigator settings in the source vault" });
		expect(sourceBanner({ vaultProfiles: [{ id: "default" }] }, [LOGO])).toEqual({ skipped: "banner: the source vault's Notebook Navigator settings name no banner" });
		expect(sourceBanner(settings(LOGO), [])).toEqual({ skipped: `banner: ${LOGO}, named in the source vault's Notebook Navigator settings, is missing in the source vault` });
	});

	it("refuses a banner that is no plain vault-relative path to an image", () => {
		for (const bad of ["../outside.jpg", "Media/../../x.jpg", "/abs/logo.jpg", "C:/logo.jpg", "Media//x.jpg", "Media\\x.jpg"]) {
			expect(() => sourceBanner(settings(bad), [bad]), bad).toThrow(/Refusing Notebook Navigator banner .*not a plain vault-relative path/);
		}
		for (const bad of ["Media/logo.pdf", "Media/logo", "Media/notes.md"]) expect(() => sourceBanner(settings(bad), [bad]), bad).toThrow(/not an image/);
		for (const ok of ["a.jpg", "a.JPEG", "a.png", "a.webp", "a.gif", "a.svg"]) expect(sourceBanner(settings(ok), [ok]), ok).toEqual({ banner: ok });
	});
});

describe("navigatorSettings", () => {
	it("holds the author's choices, rainbow text colours and the banner as a vault path", () => {
		const data = navigatorSettings("Media/Vault Logo.jpg");
		expect(data).toEqual({
			startView: "navigation",
			showTooltips: true,
			dateFormat: "D MMM YYYY",
			timeFormat: "hh:mm",
			showIndentGuides: true,
			showRootFolder: false,
			showTags: false,
			showProperties: false,
			showReleaseNotes: false,
			vaultProfile: "default",
			vaultProfiles: [{ id: "default", name: "", navigationBanner: "Media/Vault Logo.jpg", navRainbow: { mode: "foreground" } }],
		});
		expect(settingsFindings(data)).toEqual([]);
		expect(navigatorBanners(data)).toEqual(["Media/Vault Logo.jpg"]);
	});

	it("has no banner without a logo", () => {
		const data = navigatorSettings(null);
		expect(navigatorBanners(data)).toEqual([]);
		expect(JSON.stringify(data)).not.toContain("navigationBanner");
	});
});

describe("navigatorBanners", () => {
	it("ignores settings without profiles and empty banners", () => {
		expect(navigatorBanners(null)).toEqual([]);
		expect(navigatorBanners({ vaultProfiles: "x" })).toEqual([]);
		expect(navigatorBanners({ vaultProfiles: [{ navigationBanner: "" }, null, { navigationBanner: "a.png" }] })).toEqual(["a.png"]);
	});
});

/** Notebook Navigator's settings and the logo from the logo snippet (scripts/demo-vault/navigator.ts). */

import { describe, expect, it } from "vitest";
import { logoImage, navigatorBanners, navigatorSettings } from "../../../scripts/demo-vault/navigator";
import { settingsFindings } from "../../../scripts/demo-vault/config";

const rule = (base64: string): string => `.x { color: red }\ndiv[data-path="0-Vault-Logo"] {\n  height: 80px;\n  background-image: url("data:image/jpeg;base64,${base64}");\n}\n`;

describe("logoImage", () => {
	it("decodes the JPEG of the 0-Vault-Logo rule", () => {
		expect([...logoImage(rule("/9j/4AAQ"))]).toEqual([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
	});

	it("throws without a 0-Vault-Logo rule or when the image is not a JPEG", () => {
		expect(() => logoImage(".x { color: red }")).toThrow(/no JPEG logo/);
		expect(() => logoImage(rule("iVBORw0KGgo="))).toThrow(/not a JPEG/);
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

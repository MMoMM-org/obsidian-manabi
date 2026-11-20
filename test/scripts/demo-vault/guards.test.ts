/** Guards on a built demo vault (scripts/demo-vault/guards.ts). */

import { describe, expect, it } from "vitest";
import { vaultProblems } from "../../../scripts/demo-vault/guards";

const NOTE = "---\ntags:\n  - manabi/note\n---\n\nSee [[Other]] and [[#Part]].\n";
const MEDIA = "Media/Images";

describe("vaultProblems", () => {
	it("accepts notes, JSON, .gitignore and links between notes", () => {
		const files = new Map([
			["A.md", NOTE],
			["Dir/Other.md", "---\ntags: []\n---\n"],
			["README.md", "# Readme\n"],
			["THIRD-PARTY-NOTICES.md", "# Notices\n"],
			[".obsidian/app.json", "{}\n"],
			[".gitignore", ".trash/\n"],
			["Templates/chapter.md", "<!-- manabi:help [[Example]] -->\n---\ntags: []\n---\n"],
		]);
		expect(vaultProblems(files, "Templates")).toEqual([]);
	});

	it("reports binaries, banners, the demo tag, old tags, bad frontmatter and missing link targets", () => {
		const files = new Map([
			["tool.exe", "x"],
			["A.md", "---\nbanner: x\ntags:\n  - kinko/demo\n---\n\n#nihongo/vocab [[Gone|g]]\n```\n[[In code]]\n```\n"],
			["B.md", "no frontmatter\n"],
			["C.md", "---\n: : :\n---\n"],
		]);
		expect(vaultProblems(files, "Templates")).toEqual([
			"tool.exe: not a note, a settings file or an image",
			"A.md: contains “banner:”",
			"A.md: contains “kinko/demo”",
			"A.md: contains “nihongo/”",
			"A.md: link to missing note “Gone”",
			"B.md: no frontmatter",
			expect.stringMatching(/^C\.md: frontmatter does not parse/),
		]);
	});

	it("allows exactly the images a note embeds or links, by name or path", () => {
		const note = `---\ntags: []\n---\n\n![[flag.png]] [[chart.svg|Chart]]\n![Pic](<${MEDIA}/pic.webp>) [Doc](${MEDIA}/doc%20a.gif)\n`;
		const files = new Map([["A.md", note]]);
		const copies = [`${MEDIA}/flag.png`, `${MEDIA}/chart.svg`, `${MEDIA}/pic.webp`, `${MEDIA}/doc a.gif`];
		expect(vaultProblems(files, "Templates", copies)).toEqual([]);
		expect(vaultProblems(files, "Templates", [...copies, `${MEDIA}/unused.png`])).toEqual([`${MEDIA}/unused.png: an image no note embeds or links`]);
	});

	it("compares images by resolved path: a second image of the same name that no link resolves to is a problem", () => {
		const files = new Map([["Notes/A.md", "---\ntags: []\n---\n\n![[flag.png]]\n"]]);
		expect(vaultProblems(files, "Templates", ["Notes/flag.png", `${MEDIA}/flag.png`])).toEqual([`${MEDIA}/flag.png: an image no note embeds or links`]);
	});

	it("scans the settings files below .obsidian for secrets, paths and email addresses", () => {
		const files = new Map([
			[".obsidian/plugins/homepage/data.json", '{"apiKey":"abc","dir":"/Users/me"}\n'],
			[".obsidian/app.json", '{"token":"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl"}\n'],
		]);
		expect(vaultProblems(files, "Templates")).toEqual([
			".obsidian/plugins/homepage/data.json: $.apiKey: secret-like key with a value",
			'.obsidian/plugins/homepage/data.json: $.dir: absolute path "/Users/me"',
			".obsidian/app.json: $.token: secret-like key with a value",
			".obsidian/app.json: $.token: looks like a JWT",
		]);
	});

	it("reports a denied file wherever it shows up, with the reason", () => {
		const files = new Map([["A.md", "---\ntags: []\n---\n\n![[RomajiEquivalents.jpg]]\n"]]);
		expect(vaultProblems(files, "Templates", ["A/RomajiEquivalents.jpg"])).toEqual([
			"A.md: link to missing note “RomajiEquivalents.jpg”",
			expect.stringMatching(/^A\/RomajiEquivalents\.jpg: denied: .*Apple/),
		]);
	});

	it("refuses PDFs, banner and cover images and a link to an image the vault lacks", () => {
		const files = new Map([["A.md", "---\ntags: []\n---\n\n![[Genki.jpg]] ![[book.jpg]] [[book.pdf]] [[gone.png]]\n"]]);
		const copies = ["Media/バナー - ばなー (Banners)/Genki.jpg", "Media/Covers/book.jpg", "Media/book.pdf"];
		expect(vaultProblems(files, "Templates", copies)).toEqual([
			"A.md: link to missing note “Genki.jpg”",
			"A.md: link to missing note “book.jpg”",
			"A.md: link to missing note “book.pdf”",
			"A.md: link to missing note “gone.png”",
			"Media/バナー - ばなー (Banners)/Genki.jpg: an image from a banner or cover folder",
			"Media/Covers/book.jpg: an image from a banner or cover folder",
			"Media/book.pdf: a PDF",
		]);
	});

	it("allows the allowlisted theme, snippet and plugin files and plugin settings, and nothing else in those folders", () => {
		const files = new Map([
			[".obsidian/plugins/homepage/data.json", "{}\n"],
			[".obsidian/plugins/manabi/data.json", "{}\n"],
			[".obsidian/plugins/translate/data.json", "{}\n"],
			[".obsidian/plugins/notebook-navigator/data.json", "{}\n"],
			[".obsidian/snippets/MetaBind.css", "x"],
			["0-Vault-Logo/.gitkeep", ""],
		]);
		const copies = [
			".obsidian/themes/Catppuccin/theme.css",
			".obsidian/themes/Catppuccin/manifest.json",
			".obsidian/snippets/Vault_Japanese_Icon.css",
			".obsidian/snippets/Vault_Japanese_Logo.css",
			".obsidian/plugins/notebook-navigator/languages.json",
			".obsidian/plugins/notebook-navigator/data.js",
			".obsidian/plugins/homepage/main.js",
			".obsidian/plugins/homepage/styles.css",
			".obsidian/plugins/obsidian-spaced-repetition/manifest.json",
			".obsidian/themes/AnuPpuccin/theme.css",
			".obsidian/plugins/translate/main.js",
			".obsidian/plugins/../plugins/translate/main.js",
			".obsidian/plugins/homepage/../translate/data.json",
			"../outside.png",
			"/etc/x.png",
		];
		expect(vaultProblems(files, "Templates", copies)).toEqual([
			".obsidian/plugins/translate/data.json: not an allowlisted theme, snippet or plugin file",
			".obsidian/snippets/MetaBind.css: not an allowlisted theme, snippet or plugin file",
			"0-Vault-Logo/.gitkeep: not a note, a settings file or an image",
			".obsidian/snippets/Vault_Japanese_Logo.css: not an allowlisted theme, snippet or plugin file",
			".obsidian/plugins/notebook-navigator/data.js: not an allowlisted theme, snippet or plugin file",
			".obsidian/themes/AnuPpuccin/theme.css: not an allowlisted theme, snippet or plugin file",
			".obsidian/plugins/translate/main.js: not an allowlisted theme, snippet or plugin file",
			".obsidian/plugins/../plugins/translate/main.js: an unsafe path",
			".obsidian/plugins/homepage/../translate/data.json: an unsafe path",
			"../outside.png: an unsafe path",
			"/etc/x.png: an unsafe path",
		]);
	});

	it("counts Notebook Navigator's banner as a used image and reports a banner the vault lacks", () => {
		const banner = (p: string): string => `${JSON.stringify({ vaultProfiles: [{ id: "default", navigationBanner: p }] })}\n`;
		const files = new Map([[".obsidian/plugins/notebook-navigator/data.json", banner("Media/Vault Logo.jpg")]]);
		expect(vaultProblems(files, "Templates", [], ["Media/Vault Logo.jpg"])).toEqual([]);
		expect(vaultProblems(files, "Templates")).toEqual(["Media/Vault Logo.jpg: Notebook Navigator's banner is not in the vault"]);
		expect(vaultProblems(new Map(), "Templates", [], ["Media/Vault Logo.jpg"])).toEqual(["Media/Vault Logo.jpg: an image no note embeds or links"]);
	});

	it("does not scan a pinned release's files for secrets, but still its data.json", () => {
		const keyish = `${JSON.stringify({ id: "0123456789abcdef0123456789abcdef", menu: { renameKey: "Rename key" } })}\n`;
		const files = new Map([
			[".obsidian/plugins/notebook-navigator/languages.json", keyish],
			[".obsidian/plugins/notebook-navigator/data.json", keyish],
		]);
		expect(vaultProblems(files, "Templates")).toEqual([
			".obsidian/plugins/notebook-navigator/data.json: $.id: looks like a long hex string",
			".obsidian/plugins/notebook-navigator/data.json: $.menu.renameKey: secret-like key with a value",
		]);
	});

	it("does not look into third-party code, which may contain any text", () => {
		const files = new Map([[".obsidian/themes/Minimal/theme.css", ".x { banner: none } /* nihongo/ */"]]);
		expect(vaultProblems(files, "Templates")).toEqual([]);
	});
});

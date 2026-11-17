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

	it("refuses PDFs, banner and cover images and a link to an image the vault lacks", () => {
		const files = new Map([["A.md", "---\ntags: []\n---\n\n![[Genki.jpg]] ![[book.jpg]] [[book.pdf]] [[gone.png]]\n"]]);
		const copies = ["Media/バナー - ばなー (Banners)/Genki.jpg", "Media/Covers/book.jpg", "Media/book.pdf"];
		expect(vaultProblems(files, "Templates", copies)).toEqual([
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
			[".obsidian/snippets/MetaBind.css", "x"],
			["0-Vault-Logo/.gitkeep", ""],
		]);
		const copies = [
			".obsidian/themes/Catppuccin/theme.css",
			".obsidian/themes/Catppuccin/manifest.json",
			".obsidian/snippets/Vault_Japanese_Logo.css",
			".obsidian/plugins/homepage/main.js",
			".obsidian/plugins/homepage/styles.css",
			".obsidian/plugins/obsidian-spaced-repetition/manifest.json",
			".obsidian/themes/AnuPpuccin/theme.css",
			".obsidian/plugins/translate/main.js",
		];
		expect(vaultProblems(files, "Templates", copies)).toEqual([
			".obsidian/plugins/translate/data.json: not an allowlisted theme, snippet or plugin file",
			".obsidian/snippets/MetaBind.css: not an allowlisted theme, snippet or plugin file",
			".obsidian/themes/AnuPpuccin/theme.css: not an allowlisted theme, snippet or plugin file",
			".obsidian/plugins/translate/main.js: not an allowlisted theme, snippet or plugin file",
		]);
	});

	it("does not look into third-party code, which may contain any text", () => {
		const files = new Map([[".obsidian/themes/Minimal/theme.css", ".x { banner: none } /* nihongo/ */"]]);
		expect(vaultProblems(files, "Templates")).toEqual([]);
	});
});

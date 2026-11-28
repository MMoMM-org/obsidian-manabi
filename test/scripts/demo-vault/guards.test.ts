/** Guards on a built demo vault (scripts/demo-vault/guards.ts). */

import { describe, expect, it } from "vitest";
import { vaultProblems } from "../../../scripts/demo-vault/guards";
import { NOTICES_FILE } from "../../../scripts/demo-vault/notices";
import { DOCUMENTATION_FOLDER, romajiTableFile } from "../../../scripts/demo-vault/vault";

const NOTE = "---\ntags:\n  - manabi/note\n---\n\nSee [[Other]] and [[#Part]].\n";
const EMPTY_NOTE = "---\ntags: []\n---\n";
const MEDIA = "Media/Images";

/** The guard problems of `files`, with every `.md` in it counted as a selected note. */
function problems(files: ReadonlyMap<string, string>, copies: readonly string[] = [], assets: readonly string[] = []): string[] {
	return vaultProblems(files, "Templates", copies, assets, new Set([...files.keys()].filter((p) => p.endsWith(".md"))));
}

describe("vaultProblems", () => {
	it("DB-1.5 checks old-tag residue in the text but not inside web URLs", () => {
		const files = new Map([
			["A.md", "---\ntags: []\n---\nSource: [https://example.com/flashcard/gakushuu/](https://example.com/flashcard/gakushuu/)\n"],
			["B.md", "---\ntags: []\n---\nOld root gakushuu/books here.\n"],
		]);
		expect(problems(files)).toEqual(["B.md: contains “gakushuu/”"]);
	});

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
		expect(problems(files)).toEqual([]);
	});

	it("reports binaries, banners, the demo tag, old tags, bad frontmatter and missing link targets", () => {
		const files = new Map([
			["tool.exe", "x"],
			["A.md", "---\nbanner: x\ntags:\n  - kinko/demo\n---\n\n#nihongo/vocab [[Gone|g]]\n```\n[[In code]]\n```\n"],
			["B.md", "no frontmatter\n"],
			["C.md", "---\n: : :\n---\n"],
		]);
		expect(problems(files)).toEqual([
			"tool.exe: not a note, a settings file or an image",
			"A.md: contains “banner:”",
			"A.md: contains “kinko/”",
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
		expect(problems(files, copies)).toEqual([]);
		expect(problems(files, [...copies, `${MEDIA}/unused.png`])).toEqual([`${MEDIA}/unused.png: an image no note embeds or links`]);
	});

	it("compares images by resolved path: a second image of the same name that no link resolves to is a problem", () => {
		const files = new Map([["Notes/A.md", "---\ntags: []\n---\n\n![[flag.png]]\n"]]);
		expect(problems(files, ["Notes/flag.png", `${MEDIA}/flag.png`])).toEqual([`${MEDIA}/flag.png: an image no note embeds or links`]);
	});

	it("scans the settings files below .obsidian for secrets, paths and email addresses", () => {
		const files = new Map([
			[".obsidian/plugins/homepage/data.json", '{"apiKey":"abc","dir":"/Users/me"}\n'],
			[".obsidian/app.json", '{"token":"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl"}\n'],
		]);
		expect(problems(files)).toEqual([
			".obsidian/plugins/homepage/data.json: $.apiKey: secret-like key with a value",
			'.obsidian/plugins/homepage/data.json: $.dir: absolute path "/Users/me"',
			".obsidian/app.json: $.token: secret-like key with a value",
			".obsidian/app.json: $.token: looks like a JWT",
		]);
	});

	it("reports a denied file wherever it shows up, with the reason", () => {
		const files = new Map([["A.md", "---\ntags: []\n---\n\n![[RomajiEquivalents.jpg]]\n"]]);
		expect(problems(files, ["A/RomajiEquivalents.jpg"])).toEqual([
			"A.md: link to missing note “RomajiEquivalents.jpg”",
			expect.stringMatching(/^A\/RomajiEquivalents\.jpg: denied: .*Apple/),
		]);
	});

	it("refuses PDFs, banner and cover images and a link to an image the vault lacks", () => {
		const files = new Map([["A.md", "---\ntags: []\n---\n\n![[Genki.jpg]] ![[book.jpg]] [[book.pdf]] [[gone.png]]\n"]]);
		const copies = ["Media/バナー - ばなー (Banners)/Genki.jpg", "Media/Covers/book.jpg", "Media/book.pdf"];
		expect(problems(files, copies)).toEqual([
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
		expect(problems(files, copies)).toEqual([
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
		expect(problems(files, [], ["Media/Vault Logo.jpg"])).toEqual([]);
		expect(problems(files)).toEqual(["Media/Vault Logo.jpg: Notebook Navigator's banner is not in the vault"]);
		expect(problems(new Map(), [], ["Media/Vault Logo.jpg"])).toEqual(["Media/Vault Logo.jpg: an image no note embeds or links"]);
	});

	it("does not scan a pinned release's files for secrets, but still its data.json", () => {
		const keyish = `${JSON.stringify({ id: "0123456789abcdef0123456789abcdef", menu: { renameKey: "Rename key" } })}\n`;
		const files = new Map([
			[".obsidian/plugins/notebook-navigator/languages.json", keyish],
			[".obsidian/plugins/notebook-navigator/data.json", keyish],
		]);
		expect(problems(files)).toEqual([
			".obsidian/plugins/notebook-navigator/data.json: $.id: looks like a long hex string",
			".obsidian/plugins/notebook-navigator/data.json: $.menu.renameKey: secret-like key with a value",
		]);
	});

	it("does not look into third-party code, which may contain any text", () => {
		const files = new Map([[".obsidian/themes/Minimal/theme.css", ".x { banner: none } /* nihongo/ */"]]);
		expect(problems(files)).toEqual([]);
	});
});

describe("vaultProblems: selection", () => {
	const DOC = romajiTableFile().path;
	/** Every repo-provided note kind, plus one selected note. */
	const repoFiles = (): Map<string, string> =>
		new Map([
			["Manabi.md", EMPTY_NOTE],
			["Templates/vocab.md", EMPTY_NOTE],
			[DOC, EMPTY_NOTE],
			["README.md", "# Readme\n"],
			[NOTICES_FILE, "# Notices\n"],
			["Notes/A.md", EMPTY_NOTE],
		]);

	it("DB-1.5 accepts the selected notes and the repo-provided home note, templates, documentation notes, README and notices", () => {
		expect(vaultProblems(repoFiles(), "Templates", [], [], new Set(["Notes/A.md"]))).toEqual([]);
	});

	it("DB-1.5 / DB-7.3 names an .md that is neither selected nor repo-provided (home note, templates, documentation notes, README, notices)", () => {
		const files = repoFiles();
		files.set("Notes/Private.md", EMPTY_NOTE);
		files.set(`${DOCUMENTATION_FOLDER}/Extra.md`, EMPTY_NOTE);
		files.set("Sub/Manabi.md", EMPTY_NOTE);
		expect(vaultProblems(files, "Templates", ["Notes/Copied.md"], [], new Set(["Notes/A.md"]))).toEqual([
			"Notes/Private.md: neither a selected note nor one the repo provides",
			`${DOCUMENTATION_FOLDER}/Extra.md: neither a selected note nor one the repo provides`,
			"Sub/Manabi.md: neither a selected note nor one the repo provides",
			"Notes/Copied.md: neither a selected note nor one the repo provides",
		]);
		expect(vaultProblems(repoFiles(), "Templates", [], ["Notes/Asset.md"], new Set(["Notes/A.md"]))).toEqual(["Notes/Asset.md: neither a selected note nor one the repo provides"]);
	});
});

describe("vaultProblems: note content", () => {
	const scan = (text: string): string[] => problems(new Map([["Notes/A.md", text]]));

	it("DB-5.1 / DB-7.3 names the note and the finding for an e-mail, an absolute path, a file:// link and a token shape outside code", () => {
		expect(scan(`${EMPTY_NOTE}\nMail an taro@example.co.jp\n`)).toEqual(["Notes/A.md: email address"]);
		expect(scan(`${EMPTY_NOTE}\nSiehe /Users/me/vault/x.md\n`)).toEqual(['Notes/A.md: absolute path "/Users/me/vault/x.md"']);
		expect(scan(`${EMPTY_NOTE}\n[PDF](file:///tmp/buch.pdf)\n`)).toEqual(['Notes/A.md: absolute path "file:///tmp/buch.pdf"']);
		expect(scan(`${EMPTY_NOTE}\nghp_abcdefghijklmnopqrstuvwxyz0123\n`)).toEqual(["Notes/A.md: looks like a GitHub token"]);
	});

	it("DB-5.1 scans the note's properties too", () => {
		expect(scan("---\ntags: []\nquelle: /Volumes/Moon/buch.pdf\n---\n")).toEqual(['Notes/A.md: absolute path "/Volumes/Moon/buch.pdf"']);
	});

	it("DB-5.1 finds nothing inside a code block or inline code", () => {
		const fenced = "```\ntaro@example.co.jp /Users/me file:///tmp/x\nghp_abcdefghijklmnopqrstuvwxyz0123\n```\n";
		const inline = "Pfad `/Users/me/x` und ``taro@example.co.jp`` und `` a ` file:///tmp/x ``\n";
		const quoted = "> ~~~\n> /home/me/x\n> ~~~\n";
		expect(scan(`${EMPTY_NOTE}\n${fenced}${inline}${quoted}`)).toEqual([]);
	});

	it("DB-5.1 still finds a finding next to inline code and after an unclosed backtick", () => {
		expect(scan(`${EMPTY_NOTE}\n\`code\` /Users/me/x\n`)).toEqual(['Notes/A.md: absolute path "/Users/me/x"']);
		expect(scan(`${EMPTY_NOTE}\n\`\` taro@example.co.jp \`\n`)).toEqual(["Notes/A.md: email address"]);
	});

	it("DB-5.1 finds an e-mail after a line that only looks like a fence opener (backtick in the info string)", () => {
		expect(scan(`${EMPTY_NOTE}\n\`\`\`x\`\`\` hi\nMail a@b.co\n`)).toEqual(["Notes/A.md: email address"]);
	});

	it("DB-5.1 finds an e-mail after a fence that only a closer at least as long closes", () => {
		expect(scan(`${EMPTY_NOTE}\n\`\`\`\`\n\`\`\`\n\`\`\`\`\nMail a@b.co\n`)).toEqual(["Notes/A.md: email address"]);
	});

	it("DB-5.1 finds an e-mail on the first unquoted line after a fence opened in a quote", () => {
		expect(scan(`${EMPTY_NOTE}\n> \`\`\`\n> code\nMail a@b.co\n`)).toEqual(["Notes/A.md: email address"]);
	});

	it("DB-5.1 scans the repo-provided README and the templates like any note", () => {
		const files = new Map([
			["README.md", "# Readme\n/Users/me\n"],
			["Templates/vocab.md", `${EMPTY_NOTE}taro@example.co.jp\n`],
		]);
		expect(problems(files)).toEqual(['README.md: absolute path "/Users/me"', "Templates/vocab.md: email address"]);
	});
});

describe("vaultProblems: forbidden text", () => {
	it("refuses manabi/demo, kinko/ and banner: in a note", () => {
		const files = new Map([["A.md", "---\nbanner: x\ntags:\n  - manabi/demo\n  - kinko/study\n---\n"]]);
		expect(problems(files)).toEqual(["A.md: contains “banner:”", "A.md: contains “manabi/demo”", "A.md: contains “kinko/”"]);
	});
});

/** Guards on a built demo vault (scripts/demo-vault/guards.ts). */

import { describe, expect, it } from "vitest";
import { vaultProblems } from "../../../scripts/demo-vault/guards";

const NOTE = "---\ntags:\n  - manabi/note\n---\n\nSee [[Other]] and [[#Part]].\n";

describe("vaultProblems", () => {
	it("accepts notes, JSON, .gitignore and links between notes", () => {
		const files = new Map([
			["A.md", NOTE],
			["Dir/Other.md", "---\ntags: []\n---\n"],
			["README.md", "# Readme\n"],
			[".obsidian/app.json", "{}\n"],
			[".gitignore", ".trash/\n"],
			["Templates/chapter.md", "<!-- manabi:help [[Example]] -->\n---\ntags: []\n---\n"],
		]);
		expect(vaultProblems(files, "Templates")).toEqual([]);
	});

	it("reports binaries, banners, the demo tag, old tags, bad frontmatter and missing link targets", () => {
		const files = new Map([
			["cover.jpg", "x"],
			["A.md", "---\nbanner: x\ntags:\n  - kinko/demo\n---\n\n#nihongo/vocab [[Gone|g]]\n```\n[[In code]]\n```\n"],
			["B.md", "no frontmatter\n"],
			["C.md", "---\n: : :\n---\n"],
		]);
		expect(vaultProblems(files, "Templates")).toEqual([
			"cover.jpg: not a Markdown, JSON or .gitignore file",
			"A.md: contains “banner:”",
			"A.md: contains “kinko/demo”",
			"A.md: contains “nihongo/”",
			"A.md: link to missing note “Gone”",
			"B.md: no frontmatter",
			expect.stringMatching(/^C\.md: frontmatter does not parse/),
		]);
	});
});

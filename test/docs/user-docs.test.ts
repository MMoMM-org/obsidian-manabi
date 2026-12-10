/**
 * The user docs check (spec 004 ADR-4): the README and the pages in `docs/`
 * keep their links, anchors, images and README image addresses intact. The
 * helpers are tested on small fixtures first; the real-docs assertions follow.
 * The checks that need the finished pages (registry ↔ references ↔ files,
 * README shot size, command names, "own note") are defined under
 * `PAGES_COMPLETE`, which T2.6 switches on.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decodePng } from "../live/png";
import { DOC_SHOTS } from "../live/docScenes";
import { DUMP_SYNTAX_NODES_COMMAND_ID } from "../../src/services/linker-dev";
import { NO_LINK_AT_CURSOR, SHOW_TARGETS_COMMAND_NAME, TARGETS_HOVER_DISPLAY } from "../../src/services/linker-targets";
import { loadPlugin } from "../helpers/pluginEnv";
import {
	README_IMAGE_BASE,
	brokenLinks,
	githubSlug,
	headingSlugs,
	isRelative,
	markdownImages,
	markdownLinks,
	missingNames,
	readmeImageName,
	registryDrift,
	safeDecode,
	sectionOf,
	shotNameOf,
	stripCode,
	type RepoView,
} from "./helpers";

/**
 * Switched on by T2.6 once every guide page exists: the checks below that
 * need the finished pages run only when this is true.
 */
const PAGES_COMPLETE = true;

/** Registry shots no page references yet, with the reason (name → reason). */
const UNREFERENCED_SHOT_EXCEPTIONS: ReadonlyMap<string, string> = new Map();
/** Images taken by hand in the author's vault, not by `docs:screenshots` (name → what they show). */
const MANUAL_SHOTS: ReadonlyMap<string, string> = new Map([
	["showcase-home", "home note with the vault logo banner in a real study vault"],
	["showcase-chapter-banner", "chapter note with the book cover as Pixel Banner, copied from its book"],
]);
/** Registered commands the docs need not name, with the reason (full id → reason). */
const UNDOCUMENTED_COMMAND_EXCEPTIONS: ReadonlyMap<string, string> = new Map([
	[`manabi:${DUMP_SYNTAX_NODES_COMMAND_ID}`, "development-only: registered in dev builds only (UD-3.1)"],
]);

const ROOT = path.resolve(__dirname, "../..");
const IMAGES = "docs/images";
/** At most 500 KB per PNG (UD-4.7). */
const MAX_IMAGE_BYTES = 500 * 1000;
const README_SHOT = { width: 1200, height: 800 } as const;
/** "own note(s)" as words, so "Markdown note" does not match (UD-3.2). */
const OWN_NOTE = /\bown notes?\b/i;

/** README.md and every page directly in docs/ (repo-relative, posix). */
function docPages(): string[] {
	const pages = readdirSync(path.join(ROOT, "docs"))
		.filter((name) => name.endsWith(".md"))
		.map((name) => `docs/${name}`);
	return ["README.md", ...pages.sort()];
}

const repo: RepoView = {
	exists: (repoPath) => existsSync(path.join(ROOT, repoPath)),
	read: (repoPath) => {
		const file = path.join(ROOT, repoPath);
		return existsSync(file) && statSync(file).isFile() ? readFileSync(file, "utf8") : null;
	},
};

function read(repoPath: string): string {
	return readFileSync(path.join(ROOT, repoPath), "utf8");
}

/** Every image of every doc page, with the page it is on. */
function allImages(): { page: string; alt: string; src: string }[] {
	return docPages().flatMap((page) => markdownImages(read(page)).map((image) => ({ page, ...image })));
}

/** The repo path of an image: relative to its page, or the README address's file. */
function imageFile(page: string, src: string): string | null {
	const name = readmeImageName(src);
	if (name !== null) return `${IMAGES}/${name}.png`;
	return isRelative(src) ? path.posix.join(path.posix.dirname(page), safeDecode(src)) : null;
}

/** A RepoView over an in-memory set of files (fixtures). */
function fixtureRepo(files: Record<string, string>, dirs: string[] = []): RepoView {
	return {
		exists: (p) => p in files || dirs.includes(p),
		read: (p) => files[p] ?? null,
	};
}

// ── Helpers on fixtures ───────────────────────────────────────────────

describe("stripCode", () => {
	it("blanks fenced blocks and inline code, keeping the rest", () => {
		const md = "Text [a](a.md)\n```md\n[b](b.md)\n```\n`[c](c.md)` and ~~~\n~~~\n[d](d.md)\n~~~\nend";

		const stripped = stripCode(md);

		expect(stripped).toContain("[a](a.md)");
		expect(stripped).not.toContain("b.md");
		expect(stripped).not.toContain("c.md");
		expect(stripped).not.toContain("d.md");
		expect(stripped).toContain("end");
	});

	it("never lets a code span cross a blank line", () => {
		const md = "An `unclosed tick\n\n[gone](gone.md) and `x` end";

		const stripped = stripCode(md);

		expect(stripped).toContain("[gone](gone.md)");
		expect(stripped).not.toContain("`x`");
	});
});

describe("githubSlug", () => {
	it("lowercases, drops punctuation, keeps hyphens and turns each space into a hyphen", () => {
		expect(githubSlug("Note review with Spaced Repetition")).toBe("note-review-with-spaced-repetition");
		expect(githubSlug("BRAT (Beta)")).toBe("brat-beta");
		expect(githubSlug("What's new? v1.2 — notes")).toBe("whats-new-v12--notes");
		expect(githubSlug("Pre-release & tags")).toBe("pre-release--tags");
		expect(githubSlug("snake_case stays")).toBe("snake_case-stays");
	});

	it("keeps Japanese letters and drops Japanese punctuation", () => {
		expect(githubSlug("語彙 - ごい (Vocabulary)")).toBe("語彙---ごい-vocabulary");
		expect(githubSlug("日本語・カード！")).toBe("日本語カード");
	});

	it("uses the heading's text, not its Markdown", () => {
		expect(githubSlug("The `manabi-home` block")).toBe("the-manabi-home-block");
		expect(githubSlug("See [Settings](settings.md) **now**")).toBe("see-settings-now");
		expect(githubSlug("Some _italic_ word")).toBe("some-italic-word");
		expect(githubSlug("__Bold__ and snake_case_name")).toBe("bold-and-snake_case_name");
	});
});

describe("headingSlugs", () => {
	it("slugs every ATX heading outside code, numbering duplicates -1, -2", () => {
		const md = "# Manabi\n## Setup\ntext\n### Setup\n```\n## Not a heading\n```\n## Setup #\n####### seven";

		expect(headingSlugs(md)).toEqual(["manabi", "setup", "setup-1", "setup-2"]);
	});

	it("bumps a duplicate's suffix past slugs already taken, like github-slugger", () => {
		expect(headingSlugs("# A\n# A-1\n# A\n# A-1")).toEqual(["a", "a-1", "a-2", "a-1-1"]);
	});
});

describe("markdownLinks and markdownImages", () => {
	const md = [
		"See [Getting started](getting-started.md#install) and [top](#manabi).",
		"![A vocab form](images/form-new-vocab.png \"Caption\") ![](images/empty.png)",
		"[web](https://example.com) [mail](mailto:a@b.c) [spaced](<my page.md>)",
		"`[code](code.md)` ![[jp.svg|16]] [[Wiki link]]",
	].join("\n");

	it("finds the inline links (not images, not code), with titles and angle brackets removed", () => {
		expect(markdownLinks(md).map((link) => link.target)).toEqual(["getting-started.md#install", "#manabi", "https://example.com", "mailto:a@b.c", "my page.md"]);
		expect(markdownLinks(md)[0]?.text).toBe("Getting started");
	});

	it("finds the target of a linked image and of link text with brackets", () => {
		const nested = "[![Home](images/home.png)](docs/gone.md) [a [b] c](gone2.md)";

		expect(markdownLinks(nested).map((link) => link.target)).toEqual(["docs/gone.md", "gone2.md"]);
		expect(markdownLinks(nested)[1]?.text).toBe("a [b] c");
		expect(markdownImages(nested)).toEqual([{ alt: "Home", src: "images/home.png" }]);
	});

	it("accepts link titles in double quotes, single quotes and parentheses", () => {
		const titled = "[a](a.md \"A\") [b](b.md 'B') [c](c.md (C)) ![d](d.png 'D')";

		expect(markdownLinks(titled).map((link) => link.target)).toEqual(["a.md", "b.md", "c.md"]);
		expect(markdownImages(titled)).toEqual([{ alt: "d", src: "d.png" }]);
	});

	it("finds reference definitions as links and resolves reference images", () => {
		const refs = [
			"See [r][ref] and ![Shot][img] or ![Img][].",
			"",
			"[ref]: gone3.md",
			"   [IMG]: <images/shot one.png> \"Title\"",
			"[img]: images/dup.png",
			"[^note]: a footnote, not a link",
			"```",
			"[code]: code.md",
			"```",
		].join("\n");

		expect(markdownLinks(refs).map((link) => link.target)).toEqual(["gone3.md", "images/shot one.png", "images/dup.png"]);
		expect(markdownImages(refs)).toEqual([
			{ alt: "Shot", src: "images/shot one.png" },
			{ alt: "Img", src: "images/shot one.png" },
		]);
	});

	it("finds the images with their alt text, empty alt included", () => {
		expect(markdownImages(md)).toEqual([
			{ alt: "A vocab form", src: "images/form-new-vocab.png" },
			{ alt: "", src: "images/empty.png" },
		]);
	});

	it("tells relative targets from absolute ones", () => {
		expect(["page.md", "#a", "../PRIVACY.md", "images/x.png"].every(isRelative)).toBe(true);
		expect(["https://example.com", "mailto:a@b.c", "//cdn.example.com/x", "obsidian://open"].some(isRelative)).toBe(false);
	});
});

describe("brokenLinks", () => {
	const pages = {
		"README.md": "# Manabi\n## Install\n",
		"docs/index.md": "# Docs\n## Next steps\n## Next steps\n",
		"docs/settings.md": "# Settings\n## 日本語の柱 (Pillars)\n",
		"docs/日本.md": "# 日本\n## 見出し\n",
		"docs/my page.md": "# My page\n",
		"PRIVACY.md": "# Privacy\n",
	};

	it("passes links to existing pages, folders and headings in the same and other pages", () => {
		const md = [
			"[self](#docs) [dup](#next-steps-1) [other](settings.md#日本語の柱-pillars)",
			"[up](../README.md#install) [privacy](../PRIVACY.md) [folder](images/) [web](https://example.com/x#y)",
		].join("\n");

		expect(brokenLinks("docs/index.md", md, fixtureRepo(pages, ["docs/images"]))).toEqual([]);
	});

	it("decodes percent-encoded files and anchors and reads angle-bracket targets", () => {
		const md = "[jp](%E6%97%A5%E6%9C%AC.md#%E8%A6%8B%E5%87%BA%E3%81%97) [raw](日本.md#見出し) [spaced](<my page.md#my-page>)";

		expect(brokenLinks("docs/index.md", md, fixtureRepo(pages))).toEqual([]);
	});

	it("checks the outer target of a linked image, bracketed link text and reference definitions", () => {
		const md = "[![Home](images/home.png)](gone.md) [a [b] c](gone2.md)\n\n[r][ref]\n\n[ref]: gone3.md\n[ok]: settings.md#settings";

		expect(brokenLinks("docs/index.md", md, fixtureRepo(pages))).toEqual([
			"docs/index.md: gone.md (no such file)",
			"docs/index.md: gone2.md (no such file)",
			"docs/index.md: gone3.md (no such file)",
		]);
	});

	it("names each missing page and missing anchor", () => {
		const md = "[a](#missing) [b](nowhere.md) [c](settings.md#install) [d](%E6%97%A5.md)";

		expect(brokenLinks("docs/index.md", md, fixtureRepo(pages))).toEqual([
			"docs/index.md: #missing (no such heading)",
			"docs/index.md: nowhere.md (no such file)",
			"docs/index.md: settings.md#install (no such heading)",
			"docs/index.md: %E6%97%A5.md (no such file)",
		]);
	});

	it("checks the repo's own blob/main addresses like relative links", () => {
		const base = "https://github.com/MMoMM-org/obsidian-manabi/blob/main/";
		const md = `[ok](${base}docs/settings.md#settings) [gone](${base}docs/gone.md) [anchor](${base}README.md#nope)`;

		expect(brokenLinks("README.md", md, fixtureRepo(pages))).toEqual([
			`README.md: ${base}docs/gone.md (no such file)`,
			`README.md: ${base}README.md#nope (no such heading)`,
		]);
	});
});

describe("README image addresses and shot names", () => {
	it("reads the shot name from the README address only", () => {
		expect(readmeImageName(`${README_IMAGE_BASE}readme-home.png`)).toBe("readme-home");
		expect(readmeImageName("https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/dev/docs/images/readme-home.png")).toBeNull();
		expect(readmeImageName("docs/images/readme-home.png")).toBeNull();
		expect(readmeImageName(`${README_IMAGE_BASE}readme-home.jpg`)).toBeNull();
	});

	it("reads the shot name from a relative docs image or the README address", () => {
		expect(shotNameOf("images/note-book.png")).toBe("note-book");
		expect(shotNameOf("docs/images/note-book.png")).toBe("note-book");
		expect(shotNameOf(`${README_IMAGE_BASE}readme-home.png`)).toBe("readme-home");
		expect(shotNameOf("images/sub/x.png")).toBeNull();
		expect(shotNameOf("https://example.com/images/x.png")).toBeNull();
	});
});

describe("registryDrift", () => {
	it("is empty when registry, references and files agree", () => {
		expect(registryDrift({ registry: ["a", "b"], referenced: ["b", "a", "a"], files: ["a", "b"] })).toEqual({ unreferenced: [], unregistered: [], missingFiles: [], unusedFiles: [] });
	});

	it("names each kind of drift, leaving out the excepted unreferenced shots", () => {
		const drift = registryDrift({ registry: ["a", "b", "c"], referenced: ["a", "x"], files: ["a", "c", "old"] }, new Set(["c"]));

		expect(drift).toEqual({ unreferenced: ["b"], unregistered: ["x"], missingFiles: ["b"], unusedFiles: ["old"] });
	});
});

describe("missingNames", () => {
	it("lists the names the text does not contain", () => {
		expect(missingNames(["New vocab", "New note…", "Open home note"], "Run **New vocab** or **New note…**.")).toEqual(["Open home note"]);
	});
});

describe("sectionOf", () => {
	const md = "# Page\n## A\na text\n### A.1\nsub text\n```\n## Not a heading\n```\n## B\nlast words";

	it("returns the text under a heading, subsections and code included, up to the next heading of its level", () => {
		const a = sectionOf(md, "A");

		expect(a).toContain("a text");
		expect(a).toContain("sub text");
		expect(a).toContain("## Not a heading");
		expect(a).not.toContain("last words");
	});

	it("ends a subsection at the next heading of a higher level, and the last section at the page end", () => {
		expect(sectionOf(md, "A.1")).not.toContain("last words");
		expect(sectionOf(md, "B")).toBe("last words");
	});

	it("is null for a heading the page lacks or that only appears in code", () => {
		expect(sectionOf(md, "C")).toBeNull();
		expect(sectionOf(md, "Not a heading")).toBeNull();
	});
});

describe("OWN_NOTE", () => {
	it('matches "own note" but not "Markdown note"', () => {
		expect(OWN_NOTE.test("Manabi notes are ordinary Markdown notes.")).toBe(false);
		expect(OWN_NOTE.test("Each word gets its own note.")).toBe(true);
		expect(OWN_NOTE.test("Words get their own notes.")).toBe(true);
	});
});

// ── The real docs: active now ─────────────────────────────────────────

describe("user docs: links and images", () => {
	it("finds the README and the docs pages", () => {
		expect(docPages()).toEqual(expect.arrayContaining(["README.md", "docs/configuration.md"]));
	});

	it("UD-2.7 every relative link and anchor in README.md and docs/*.md resolves", () => {
		const broken = docPages().flatMap((page) => brokenLinks(page, read(page), repo));

		expect(broken).toEqual([]);
	});

	it("UD-4.5 every image has alt text", () => {
		const withoutAlt = allImages().filter((image) => image.alt.trim() === "").map((image) => `${image.page}: ${image.src}`);

		expect(withoutAlt).toEqual([]);
	});

	it("UD-4.7 every referenced image is a PNG that exists and is at most 500 KB", () => {
		const problems = allImages().flatMap(({ page, src }) => {
			const file = imageFile(page, src);
			if (file === null || !file.endsWith(".png")) return [`${page}: ${src} (not a local PNG)`];
			if (!repo.exists(file)) return [`${page}: ${src} (no such file)`];
			const bytes = statSync(path.join(ROOT, file)).size;
			return bytes > MAX_IMAGE_BYTES ? [`${page}: ${src} (${bytes} bytes)`] : [];
		});

		expect(problems).toEqual([]);
	});

	it("UD-1.2 README images use the raw.githubusercontent address on main; doc pages reference images relatively", () => {
		const wrong = allImages()
			.filter(({ page, src }) => (page === "README.md" ? readmeImageName(src) === null : !isRelative(src)))
			.map(({ page, src }) => `${page}: ${src}`);

		expect(wrong).toEqual([]);
	});
});

// ── The real docs: switched on by T2.6 (PAGES_COMPLETE) ───────────────

describe("user docs: complete pages", () => {
	it("the prepared checks wait for PAGES_COMPLETE (T2.6)", () => {
		expect(typeof PAGES_COMPLETE).toBe("boolean");
	});

	if (PAGES_COMPLETE) {
		it("UD-4.6 references every shot of the registry and the manual shots, only those, and each file exists", () => {
			const referenced = allImages()
				.map(({ src }) => shotNameOf(src))
				.filter((name): name is string => name !== null);
			const files = readdirSync(path.join(ROOT, IMAGES))
				.filter((name) => name.endsWith(".png"))
				.map((name) => name.slice(0, -".png".length));

			const drift = registryDrift({ registry: [...DOC_SHOTS.map((shot) => shot.name), ...MANUAL_SHOTS.keys()], referenced, files }, new Set(UNREFERENCED_SHOT_EXCEPTIONS.keys()));

			expect(drift).toEqual({ unreferenced: [], unregistered: [], missingFiles: [], unusedFiles: [] });
		});

		it("UD-8.1 the README shots are 1200 × 800", () => {
			const sizes = DOC_SHOTS.filter((shot) => shot.region === "window").map((shot) => {
				const { width, height } = decodePng(readFileSync(path.join(ROOT, IMAGES, `${shot.name}.png`)));
				return { name: shot.name, width, height };
			});

			expect(sizes.length).toBeGreaterThan(0);
			for (const size of sizes) expect(size).toEqual({ name: size.name, ...README_SHOT });
		});

		it("UD-3.1 the docs name every registered command (development-only excepted)", async () => {
			const { app } = await loadPlugin();
			const names = Object.values(app.commands.commands)
				.filter((command) => !UNDOCUMENTED_COMMAND_EXCEPTIONS.has(command.id))
				.map((command) => command.name);
			const docs = docPages().map(read).join("\n");

			expect(names.length).toBeGreaterThan(0);
			expect(missingNames(names, docs)).toEqual([]);
		});

		it('UD-3.2 the docs never say "own note"', () => {
			const pages = docPages().filter((page) => OWN_NOTE.test(read(page)));

			expect(pages).toEqual([]);
		});
	}
});

// ── The real docs: words with several notes (spec 005, issue #46) ─────

describe("user docs: words with several notes", () => {
	const NOTE_KINDS = "docs/note-kinds.md";
	const SECTION = "Words with several notes";
	const section = () => sectionOf(read(NOTE_KINDS), SECTION) ?? "";

	it("the automatic links docs have a section on words with several notes", () => {
		expect(sectionOf(read(NOTE_KINDS), SECTION)).not.toBeNull();
	});

	// Spec 005 F2 (marker, strip, previews, touch), F5 (menu and command), F6 (numbered targets), F1 (target order).
	it("names the marker, the strip, its preview source, the menu, the command and its notice, and both settings", () => {
		const names = ["double underline", "a strip above it", TARGETS_HOVER_DISPLAY, "**Right-click the word**", SHOW_TARGETS_COMMAND_NAME, NO_LINK_AT_CURSOR, "press and hold the word", "**Numbered targets**", "**Target order**", "Settings → Linking"];

		expect(missingNames(names, section())).toEqual([]);
	});

	it("says what clicking the word opens, how the order is decided and how the Reading view works with the keyboard", () => {
		const phrases: Array<[string, RegExp]> = [
			["opens the first target", /\*\*Click the word\*\* to open its first target/],
			["title before alias", /have the word as title come before notes that\s+have it as alias/],
			["Reading view", /\bReading view\b/],
			["Tab moves to the word", /\bTab moves to the word\b/],
			["Enter opens the first target", /\bEnter opens its first target\b/],
		];

		expect(phrases.filter(([, pattern]) => !pattern.test(section())).map(([label]) => label)).toEqual([]);
	});

	// Spec 005 F3: in a note that owns the word itself.
	it("describes the links in a note that owns the word itself", () => {
		expect(section()).toMatch(/note itself/);
		expect(section()).toMatch(/other notes/);
	});

	it("the README points to the section", () => {
		const anchor = `docs/note-kinds.md#${githubSlug(SECTION)}`;

		expect(markdownLinks(read("README.md")).map((link) => link.target).filter((target) => target.endsWith(anchor))).not.toEqual([]);
	});
});

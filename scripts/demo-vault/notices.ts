/**
 * Licences of the third-party themes and plugins the demo vault ships
 * (scripts/README.md, "build-demo-vault"). Each component's repository comes
 * from obsidianmd/obsidian-releases (community-plugins.json,
 * community-css-themes.json); its LICENSE is kept in `licenses/`. A
 * component without an entry here is never shipped. Dev-only.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Component } from "./config";
import { NAVIGATOR_ID } from "./navigator";

const LICENSE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "licenses");

export interface LicenseInfo {
	repo: string;
	/** SPDX id. */
	license: string;
	copyright: string;
	/** File in `licenses/`, the upstream LICENSE text. */
	file: string;
	/** Tag of the shipped version, when the repository has one. */
	tag?: (version: string) => string;
}

/** By theme name or plugin id; checked 2026-11-17 against the upstream repositories. */
export const LICENSES: Readonly<Record<string, LicenseInfo>> = {
	Catppuccin: { repo: "catppuccin/obsidian", license: "MIT", copyright: "Copyright (c) 2021 Catppuccin", file: "catppuccin_obsidian.txt" },
	Minimal: {
		repo: "kepano/obsidian-minimal",
		license: "MIT",
		copyright: "Copyright (c) 2020-2024 Steph Ango (@kepano)",
		file: "kepano_obsidian-minimal.txt",
		tag: (v) => v,
	},
	"obsidian-spaced-repetition": {
		repo: "st3v3nmw/obsidian-spaced-repetition",
		license: "MIT",
		copyright: "Copyright (c) 2021 - 2024 Stephen Mwangi",
		file: "st3v3nmw_obsidian-spaced-repetition.txt",
		tag: (v) => v,
	},
	"obsidian-style-settings": {
		repo: "obsidian-community/obsidian-style-settings",
		license: "GPL-3.0",
		copyright: "No copyright line in the LICENSE file; author mgmeyers (manifest)",
		file: "obsidian-community_obsidian-style-settings.txt",
		tag: (v) => v,
	},
	"obsidian-minimal-settings": {
		repo: "kepano/obsidian-minimal-settings",
		license: "MIT",
		copyright: "Copyright (c) 2020 Steph Ango",
		file: "kepano_obsidian-minimal-settings.txt",
		tag: (v) => v,
	},
	iconic: { repo: "gfxholo/iconic", license: "MIT-0", copyright: "Copyright 2024-2026 Holo", file: "gfxholo_iconic.txt", tag: (v) => v },
	homepage: {
		repo: "mirnovov/obsidian-homepage",
		license: "MIT",
		copyright: "Copyright (c) 2020-present Obsidian, novov",
		file: "mirnovov_obsidian-homepage.txt",
		tag: (v) => v,
	},
	"notebook-navigator": {
		repo: "johansan/notebook-navigator",
		license: "GPL-3.0",
		copyright: "Copyright (c) 2025 Johan Sanneblad",
		file: "johansan_notebook-navigator.txt",
		tag: (v) => v,
	},
	"supercharged-links-obsidian": {
		repo: "mdelobelle/obsidian_supercharged_links",
		license: "MIT",
		copyright: "Copyright (c) 2021 mathieu",
		file: "mdelobelle_obsidian_supercharged_links.txt",
		tag: (v) => v,
	},
};

function capitalized(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

export const NOTICES_FILE = "THIRD-PARTY-NOTICES.md";

function infoOf(c: Component): LicenseInfo {
	const info = LICENSES[c.id];
	if (info === undefined) throw new Error(`${c.kind} ${c.id} has no licence entry; it cannot be shipped`);
	return info;
}

function sourceUrl(c: Component, info: LicenseInfo): string {
	const base = `https://github.com/${info.repo}`;
	return info.tag === undefined || c.version === "" ? base : `${base}/tree/${info.tag(c.version)}`;
}

/** The CSS snippet that embeds the author's vault icon. */
const ICON_SNIPPET = "Vault_Japanese_Icon";

/** The author's own images in the vault: the icon snippet and the logo file, when shipped. */
function authorImages(snippets: readonly string[], logo: string | null): string[] {
	return [...(snippets.includes(ICON_SNIPPET) ? [`the vault icon embedded in \`${ICON_SNIPPET}.css\``] : []), ...(logo === null ? [] : [`the vault logo \`${logo}\``])];
}

/** The notices file: a table of the components, then each upstream LICENSE text. */
export function noticesText(components: readonly Component[], snippets: readonly string[] = [], logo: string | null = null): string {
	const images = authorImages(snippets, logo);
	const rows = components.map((c) => {
		const info = infoOf(c);
		return `| ${c.name || c.id} | ${c.kind} | ${c.version} | [${info.repo}](${sourceUrl(c, info)}) | ${info.license} | ${info.copyright} |`;
	});
	const texts = components.map((c) => {
		const info = infoOf(c);
		const text = readFileSync(path.join(LICENSE_DIR, info.file), "utf8").replace(/\s+$/, "");
		return `## ${c.name || c.id} ${c.version}\n\n${info.license}, ${info.copyright}. Source: ${sourceUrl(c, info)}\n\n\`\`\`text\n${text}\n\`\`\`\n`;
	});
	return [
		"# Third-party notices",
		"",
		`The demo vault ships these themes and Obsidian plugins unchanged, copied from the author's vault${components.some((c) => c.id === NAVIGATOR_ID) ? " (Notebook Navigator from its release)" : ""}. Their`,
		"settings (`data.json`) are adapted to the demo. Each keeps its own licence; the full texts follow the table.",
		"The source code of every component is at its repository, at the tag of the shipped version where it has one.",
		"",
		...(images.length > 0 ? [`${capitalized(images.join(" and "))} ${images.length > 1 ? "are" : "is"} the author's own work: © the author, included with permission.`, ""] : []),
		"| Component | Type | Version | Repository | Licence | Copyright |",
		"| --- | --- | --- | --- | --- | --- |",
		...rows,
		"",
		...texts.flatMap((t) => [t]),
	].join("\n");
}

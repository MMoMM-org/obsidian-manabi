/**
 * FileManager over FakeVault (research §6.1). `processFrontMatter` runs inside
 * `vault.process`, so it is atomic, logged and subject to `failNext("process")`.
 * `renameFile` does not rewrite links in other notes.
 */

import type { FakeVault } from "../../helpers/fakeVault";
import type { TAbstractFile, TFile, TFolder } from "./files";
import type { MetadataCache } from "./metadataCache";
import { parseYaml, splitFrontmatter, stringifyYaml } from "./yaml";

export class FileManager {
	/** Mirrors the "Use [[Wikilinks]]" vault option (off = wikilinks). */
	useMarkdownLinks = false;

	constructor(
		private readonly vault: FakeVault,
		private readonly metadataCache: MetadataCache,
	) {}

	async processFrontMatter(file: TFile, fn: (frontmatter: Record<string, unknown>) => void): Promise<void> {
		await this.vault.process(file, (text) => {
			const block = splitFrontmatter(text);
			const parsed = block ? parseYaml(block.yaml) : {};
			const data = (parsed ?? {}) as Record<string, unknown>;
			if (typeof data !== "object" || Array.isArray(data)) throw new Error("Frontmatter is not a YAML mapping");
			fn(data);
			const body = block ? block.body : text;
			if (Object.keys(data).length === 0) return block ? `---\n---\n${body}` : text;
			return `---\n${stringifyYaml(data)}---\n${body}`;
		});
	}

	async renameFile(file: TAbstractFile, newPath: string): Promise<void> {
		await this.vault.rename(file, newPath);
	}

	async trashFile(file: TAbstractFile): Promise<void> {
		await this.vault.trash(file, true);
	}

	generateMarkdownLink(file: TFile, sourcePath: string, subpath = "", alias = ""): string {
		if (this.useMarkdownLinks) {
			const target = this.metadataCache.fileToLinktext(file, sourcePath, false).replace(/ /g, "%20");
			return `[${alias || file.basename}](${target}${subpath.replace(/ /g, "%20")})`;
		}
		const linktext = this.metadataCache.fileToLinktext(file, sourcePath);
		return `[[${linktext}${subpath}${alias ? `|${alias}` : ""}]]`;
	}

	getNewFileParent(_sourcePath: string): TFolder {
		return this.vault.getRoot();
	}
}

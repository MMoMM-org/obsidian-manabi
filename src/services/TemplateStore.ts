/**
 * Templates (PRD Features 15, 16, 21; SDD ADR-5, ADR-8, Complex Logic
 * "Template status"): vault template or bundled default, rendering with the
 * kind's system keys and the property rules, "Validate templates", status,
 * in-place update, `.new.md`, diff, skip, restore and the once-per-version
 * update notice. Vault writes go through `vault.create` / `vault.process`.
 */

import { Notice, normalizePath, TFile, type Vault } from "obsidian";
import bookTemplate from "../assets/templates/book.md";
import chapterTemplate from "../assets/templates/chapter.md";
import collectionTemplate from "../assets/templates/collection.md";
import exerciseTemplate from "../assets/templates/exercise.md";
import grammarTemplate from "../assets/templates/grammar.md";
import homeTemplate from "../assets/templates/home.md";
import kanjiTemplate from "../assets/templates/kanji.md";
import noteTemplate from "../assets/templates/note.md";
import vocabTemplate from "../assets/templates/vocab.md";
import { BOOK_CODE_PATTERN, CHAPTER_CODE_PATTERN, COLLECTION_CODE_PATTERN } from "../core/codes";
import { isEmptyValue } from "../core/form/store";
import { PROP } from "../core/schema";
import type { Settings, TemplateManifest } from "../core/settings";
import { lineDiff } from "../core/template/diff";
import { BASE_PROPERTY_RULES, TemplateError, renderTemplate, type PropertyRules, type SystemKey } from "../core/template/engine";
import { canonicalTemplate, hashTemplate, sha256Hex } from "../core/template/hash";
import { buildHelpHeader } from "../core/template/header";
import { decideTemplateStatus, type StatusDecision } from "../core/template/status";
import type { DiffLine, FieldDef, ManabiError, PlaceholderDef, RenderResult, TemplateId, TemplateStatus, UpdateResult, ValidationReport, Value } from "../core/types";
import { guardedYaml, type Yaml } from "../core/yaml";
import type { KindRegistry } from "../kinds/registry";
import { fieldAliases, splitVariants } from "../kinds/shared";
import type { NoteKind } from "../kinds/types";
import { AUTO_KEYS, PLACEHOLDERS, TEMPLATE_IDS, placeholdersFor, sampleValues } from "./TemplateCatalogue";
import type { FolderRoles } from "./FolderRoles";

const BODIES: Readonly<Record<TemplateId, string>> = {
	vocab: vocabTemplate,
	kanji: kanjiTemplate,
	grammar: grammarTemplate,
	collection: collectionTemplate,
	note: noteTemplate,
	book: bookTemplate,
	chapter: chapterTemplate,
	exercise: exerciseTemplate,
	home: homeTemplate,
};

/** SDD type rules plus the code patterns of core/codes. */
export const PROPERTY_RULES: PropertyRules = {
	...BASE_PROPERTY_RULES,
	[PROP.bookCode]: { type: "pattern", pattern: BOOK_CODE_PATTERN },
	[PROP.collectionCode]: { type: "pattern", pattern: COLLECTION_CODE_PATTERN },
	[PROP.chapterCode]: { type: "pattern", pattern: CHAPTER_CODE_PATTERN },
};

/** Forms with one value are written as a scalar, several as a list (SDD Data Storage Changes). */
const SCALAR_WHEN_ONE = "forms_";
const NEW_SUFFIX = ".new.md";

export type TemplateSource = "vault" | "bundled";
export type PathResult = { ok: true; path: string } | { ok: false; error: ManabiError };
export type WriteResult = { ok: true } | { ok: false; error: ManabiError };

export interface ResolvedTemplate {
	text: string;
	source: TemplateSource;
	/** Where the vault template lives (or would live). */
	path: string;
}

export interface RenderOptions {
	/** "Use default once" (AC-15.4): ignore the vault template, no notice. */
	useDefault?: boolean;
	/** Keys that need the context or the card format (context tags, computed, banner, card tag); win over the kind's keys. */
	systemKeys?: readonly SystemKey[];
}

/** The slice of `App` TemplateStore uses. */
export interface TemplateApp {
	vault: Pick<Vault, "read" | "create" | "process">;
}

export interface TemplateStoreDeps {
	app: TemplateApp;
	folders: Pick<FolderRoles, "folderOf" | "findEntry" | "ensureFolder">;
	kinds: Pick<KindRegistry, "get">;
	settings: () => Settings;
	/** The live `ManabiData.templates`; mutated, then `save()` is called. */
	manifest: () => TemplateManifest;
	save: () => Promise<void>;
	pluginVersion: string;
	/** Obsidian's parseYaml / stringifyYaml; the scalar quoting guard is added here. */
	yaml: Yaml;
}

/** A render error that names the template, for "Open template" / "Use default once". */
export class TemplateRenderError extends TemplateError {
	constructor(
		cause: TemplateError,
		readonly templateId: TemplateId,
		readonly path: string,
		readonly source: TemplateSource,
	) {
		super(cause.code, cause.message, cause.problems);
		this.name = "TemplateRenderError";
	}
}

/** Thrown inside `vault.process` when the file is no longer the one Manabi wrote. */
class ChangedDuringUpdate extends Error {}

function manabiError(code: ManabiError["code"], message: string, detail?: string): ManabiError {
	return { code, message, detail };
}

function errorDetail(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}

/** A field's property value: `multi` text becomes variants (forms: one variant as a scalar). */
function propertyValue(field: FieldDef, property: string, v: Value | undefined): Value | undefined {
	if (v === undefined || isEmptyValue(v)) return undefined;
	if (field.type !== "multi") return v;
	const variants = splitVariants(v);
	if (variants.length === 0) return undefined;
	return property.startsWith(SCALAR_WHEN_ONE) && variants.length === 1 ? variants[0] : variants;
}

/** What `render` derives from the kind alone: kind tags, field tags, field properties, contributed aliases. */
export function kindSystemKeys(kind: NoteKind, values: Readonly<Record<string, Value>>, root: string): SystemKey[] {
	const tags = [...kind.kindTags(values, root)];
	const keys: SystemKey[] = [];
	for (const field of kind.fields) {
		const v = values[field.id];
		if (field.out?.tag && v !== undefined) tags.push(...field.out.tag(v, root));
		const property = field.out?.property;
		const value = property === undefined ? undefined : propertyValue(field, property, v);
		if (property !== undefined && value !== undefined) keys.push({ key: property, value });
	}
	const aliases = fieldAliases(kind.fields, values);
	if (aliases.length > 0) keys.push({ key: PROP.aliases, value: aliases });
	return [{ key: PROP.tags, value: tags.filter((t) => t !== "") }, ...keys];
}

export class TemplateStore {
	/** Opens the update dialog; set by the UI layer. */
	onCheckUpdates: (() => void) | null = null;
	private readonly yaml: Yaml;
	private readonly bundledHashes = new Map<TemplateId, Promise<string>>();

	constructor(private readonly deps: TemplateStoreDeps) {
		this.yaml = guardedYaml(deps.yaml);
	}

	/** The default template: generated help header plus the bundled body (AC-15.2). */
	bundledText(id: TemplateId): string {
		return buildHelpHeader(id, PLACEHOLDERS, AUTO_KEYS[id]) + BODIES[id];
	}

	placeholders(id: TemplateId): PlaceholderDef[] {
		return placeholdersFor(id);
	}

	/** Vault template if present, else the bundled default with a Restore notice (AC-15.1). */
	async resolve(id: TemplateId, opts: { useDefault?: boolean; notify?: boolean } = {}): Promise<ResolvedTemplate> {
		const path = this.requirePath(id);
		const file = opts.useDefault === true ? null : this.fileAt(path);
		if (file !== null) return { text: await this.deps.app.vault.read(file), source: "vault", path };
		if (opts.useDefault !== true && opts.notify !== false) this.restoreNotice(id);
		return { text: this.bundledText(id), source: "bundled", path };
	}

	/** Renders a note; throws `TemplateRenderError` on invalid frontmatter, nothing is written (AC-15.4). */
	async render(id: TemplateId, kind: NoteKind | null, values: Record<string, Value>, root: string, opts: RenderOptions = {}): Promise<RenderResult> {
		return this.renderResolved(await this.resolve(id, { useDefault: opts.useDefault }), id, kind, values, root, opts.systemKeys ?? []);
	}

	/** Each template rendered with sample values; nothing is written (AC-15.6). */
	async validateAll(): Promise<ValidationReport> {
		const settings = this.deps.settings();
		const entries: ValidationReport["entries"] = [];
		for (const id of TEMPLATE_IDS) {
			const kind = id === "home" ? null : this.deps.kinds.get(id, settings);
			const problems = await this.problemsOf(id, kind, settings.tagRoot);
			entries.push({ id, ok: problems.length === 0, problems });
		}
		return { entries };
	}

	/** default / modified / update / missing for every template (AC-15.7); adopts W := C where the table says so. */
	async status(): Promise<TemplateStatus[]> {
		const rows: TemplateStatus[] = [];
		let adopted = false;
		for (const id of TEMPLATE_IDS) {
			const { path, decision } = await this.inspect(id);
			adopted = this.adopt(id, decision) || adopted;
			rows.push({ id, path, status: decision.status, newerAvailable: decision.newerAvailable });
		}
		if (adopted) await this.deps.save();
		return rows;
	}

	/** Replaces a provably unchanged template in place; the hash is re-checked inside `vault.process` (AC-16.2). */
	async update(id: TemplateId): Promise<UpdateResult> {
		const { file, decision } = await this.inspect(id);
		if (file === null) return { ok: false, reason: "missing" };
		if (this.adopt(id, decision)) await this.deps.save();
		if (decision.status === "default") return { ok: true };
		if (decision.status !== "update") return { ok: false, reason: "modified" };
		const written = this.deps.manifest().entries[id]?.writtenHash ?? "";
		const bundled = this.bundledText(id);
		try {
			await this.deps.app.vault.process(file, (data) => {
				if (syncHash(data) !== written) throw new ChangedDuringUpdate();
				return bundled;
			});
		} catch (e) {
			if (e instanceof ChangedDuringUpdate) return { ok: false, reason: "changed-during-update" };
			return { ok: false, reason: "changed-during-update", error: manabiError("write-failed", "The template could not be updated.", errorDetail(e)) };
		}
		await this.recordWritten(id);
		return { ok: true };
	}

	/** Saves the new default as `<id>.new.md` next to the template; never overwrites (AC-16.3). */
	async saveNewNext(id: TemplateId): Promise<PathResult> {
		const path = this.requirePath(id).replace(/\.md$/, NEW_SUFFIX);
		const written = await this.createFile(path, this.bundledText(id));
		return written.ok ? { ok: true, path } : written;
	}

	/** Restores a missing template from the bundled default (AC-16.5). */
	async restore(id: TemplateId): Promise<WriteResult> {
		const written = await this.createFile(this.requirePath(id), this.bundledText(id));
		if (written.ok) await this.recordWritten(id);
		return written;
	}

	/** The current bundled hash is not offered again (AC-16.4). */
	async skip(id: TemplateId): Promise<void> {
		const entries = this.deps.manifest().entries;
		const hash = await this.bundledHash(id);
		const entry = entries[id] ?? { writtenHash: "", skippedHashes: [] };
		if (!entry.skippedHashes.includes(hash)) entry.skippedHashes.push(hash);
		entries[id] = entry;
		await this.deps.save();
	}

	/** Vault template → bundled default, line by line (AC-16.3). */
	async diff(id: TemplateId): Promise<DiffLine[]> {
		const file = this.fileAt(this.requirePath(id));
		const current = file === null ? "" : await this.deps.app.vault.read(file);
		return lineDiff(current, this.bundledText(id));
	}

	/** At most one notice per plugin version when an update is available and notices are on (AC-16.1). */
	async notifyUpdatesOnce(): Promise<boolean> {
		const manifest = this.deps.manifest();
		const version = this.deps.pluginVersion;
		if (!this.deps.settings().templateNotices || manifest.lastNotifiedVersion === version) return false;
		const pending = (await this.status()).some((row) => row.newerAvailable);
		if (!pending) return false;
		manifest.lastNotifiedVersion = version;
		await this.deps.save();
		this.notice(`Manabi ${version} has newer templates. `, "Check for template updates", () => this.onCheckUpdates?.());
		return true;
	}

	// ── Internals ──────────────────────────────────────────────────────

	private renderResolved(t: ResolvedTemplate, id: TemplateId, kind: NoteKind | null, values: Record<string, Value>, root: string, extra: readonly SystemKey[]): RenderResult {
		const systemKeys = [...(kind === null ? [] : kindSystemKeys(kind, values, root)), ...extra];
		try {
			return renderTemplate({ template: t.text, values, placeholders: placeholdersFor(id), systemKeys, rules: PROPERTY_RULES, yaml: this.yaml });
		} catch (e) {
			if (e instanceof TemplateError) throw new TemplateRenderError(e, id, t.path, t.source);
			throw e;
		}
	}

	private async problemsOf(id: TemplateId, kind: NoteKind | null, root: string): Promise<string[]> {
		const template = await this.resolve(id, { notify: false });
		try {
			const { warnings } = this.renderResolved(template, id, kind, sampleValues(id), root, []);
			return warnings.map((name) => `Unknown placeholder {{${name}}} is left as written.`);
		} catch (e) {
			if (!(e instanceof TemplateError)) throw e;
			return e.code === "template-yaml" ? [`${e.message} ${e.detail}`] : [...e.problems];
		}
	}

	private async inspect(id: TemplateId): Promise<{ path: string; file: TFile | null; decision: StatusDecision }> {
		const path = this.requirePath(id);
		const file = this.fileAt(path);
		const currentHash = file === null ? null : await hashTemplate(await this.deps.app.vault.read(file));
		const entry = this.deps.manifest().entries[id];
		return { path, file, decision: decideTemplateStatus({ bundledHash: await this.bundledHash(id), currentHash, entry }) };
	}

	/** W := C when the file already equals the default; true when the manifest changed. */
	private adopt(id: TemplateId, decision: StatusDecision): boolean {
		if (decision.adoptHash === null) return false;
		const entries = this.deps.manifest().entries;
		entries[id] = { writtenHash: decision.adoptHash, skippedHashes: entries[id]?.skippedHashes ?? [] };
		return true;
	}

	private async recordWritten(id: TemplateId): Promise<void> {
		const entries = this.deps.manifest().entries;
		entries[id] = { writtenHash: await this.bundledHash(id), skippedHashes: entries[id]?.skippedHashes ?? [] };
		await this.deps.save();
	}

	private bundledHash(id: TemplateId): Promise<string> {
		let hash = this.bundledHashes.get(id);
		if (hash === undefined) {
			hash = hashTemplate(this.bundledText(id));
			this.bundledHashes.set(id, hash);
		}
		return hash;
	}

	private pathOf(id: TemplateId): PathResult {
		const folder = this.deps.folders.folderOf("templates");
		if (!folder.ok) return folder;
		return { ok: true, path: normalizePath(folder.value === "" ? `${id}.md` : `${folder.value}/${id}.md`) };
	}

	/** An invalid template folder setting is rejected by the settings tab; reaching here is a bug. */
	private requirePath(id: TemplateId): string {
		const result = this.pathOf(id);
		if (!result.ok) throw new Error(`${result.error.message} (${result.error.detail ?? ""})`);
		return result.path;
	}

	private fileAt(path: string): TFile | null {
		const entry = this.deps.folders.findEntry(path);
		return entry instanceof TFile ? entry : null;
	}

	private async createFile(path: string, text: string): Promise<WriteResult> {
		if (this.deps.folders.findEntry(path) !== null) {
			return { ok: false, error: manabiError("path-blocked", `${path} already exists. Rename or delete it first.`) };
		}
		try {
			const slash = path.lastIndexOf("/");
			if (slash > 0) await this.deps.folders.ensureFolder(path.slice(0, slash));
			await this.deps.app.vault.create(path, text);
			return { ok: true };
		} catch (e) {
			return { ok: false, error: manabiError("write-failed", `Could not write ${path}.`, errorDetail(e)) };
		}
	}

	private restoreNotice(id: TemplateId): void {
		this.notice(`Template “${id}” is missing. Manabi used the built-in default. `, "Restore template", () => {
			void this.restore(id).then((r) => {
				new Notice(r.ok ? `Template “${id}” restored.` : r.error.message);
			});
		});
	}

	private notice(message: string, action: string, run: () => void): void {
		const fragment = createFragment((f) => {
			f.appendText(message);
			f.createEl("button", { text: action }).addEventListener("click", run);
		});
		new Notice(fragment);
	}
}

/** Synchronous canonical hash for use inside the `vault.process` callback; equals `hashTemplate`. */
export function syncHash(text: string): string {
	return sha256Hex(new TextEncoder().encode(canonicalTemplate(text)));
}

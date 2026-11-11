/**
 * The view buttons' actions on top of T5.1's `openForm` (PRD AC-11.1,
 * AC-13.2, AC-13.6): Edit opens the edit form, Add opens a create form with
 * the host book or chapter as the locked context. The context carries the
 * host's full frontmatter from the metadata cache, so `copyBookProperties`
 * sees every property, not only the index whitelist.
 */

import type { App } from "obsidian";
import { PROP } from "../../core/schema";
import type { ContextNote, IndexReader, NoteSummary } from "../../core/types";
import { openForm, type FormServices, type FormTarget } from "../forms/FormView";
import type { ViewActions } from "./block";
import { textProp } from "./shared";

function frontmatterOf(app: App, path: string): Readonly<Record<string, unknown>> | null {
	const file = app.vault.getFileByPath(path);
	const fm: unknown = file === null ? undefined : app.metadataCache.getFileCache(file)?.frontmatter;
	return typeof fm === "object" && fm !== null ? (fm as Record<string, unknown>) : null;
}

/** A code property as text; "" when blank or not a text (the form then opens without context). */
function codeOf(host: NoteSummary, prop: string): string {
	try {
		return textProp(host, prop);
	} catch {
		return "";
	}
}

/** The book or chapter context of a host note; null for other notes or a missing code. */
export function contextOf(app: App, index: IndexReader, path: string): ContextNote | null {
	const host = index.get(path);
	if (host === undefined || (host.kind !== "book" && host.kind !== "chapter")) return null;
	const bookCode = codeOf(host, PROP.bookCode);
	const chapterCode = host.kind === "chapter" ? codeOf(host, PROP.chapterCode) : "";
	if (bookCode === "" || (host.kind === "chapter" && chapterCode === "")) return null;
	const props = frontmatterOf(app, path) ?? host.props;
	const ctx: ContextNote = { path: host.path, kind: host.kind, bookCode, title: host.title, tags: [...host.tags], props };
	if (host.kind === "chapter") ctx.chapterCode = chapterCode;
	return ctx;
}

function open(services: FormServices, target: FormTarget): void {
	openForm(services, target).catch((e: unknown) => console.error("manabi: could not open the form", e));
}

/**
 * `addExampleSentence` needs an editor (the sentence form replaces a
 * selection), so the caller supplies it (T5.3).
 */
export function createFormActions(services: FormServices, addExampleSentence: (path: string) => void): ViewActions {
	return {
		edit: (path) => open(services, { mode: "edit", path }),
		create: (kind, host, prefill) => {
			const context = host === null ? null : contextOf(services.app, services.index, host);
			open(services, { mode: "create", kind, context, ...(prefill === undefined ? {} : { prefill }) });
		},
		addExampleSentence,
	};
}

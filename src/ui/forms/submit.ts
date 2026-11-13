/**
 * Submit flow of a form (SDD Runtime View Primary Flow, Error Handling):
 * create through NoteCreator, save through NoteEditor, insert an example
 * sentence into its note. Works through a narrow deps object; returns what
 * the form shows next. Anything that fails after a successful create (saving
 * the remembered type, opening the note) is a Notice, never a failed create.
 */

import { MarkdownView, Notice, type App, type Editor, type TFile } from "obsidian";
import { VOCAB_TYPES } from "../../core/schema";
import type { ManabiData, Settings } from "../../core/settings";
import { errorText } from "../../core/text";
import type { KindRequest, ManabiError, Value } from "../../core/types";
import { sentenceOutput } from "../../kinds/sentence-form";
import type { NoteCreator, CreateResult } from "../../services/NoteCreator";
import type { NoteEditor } from "../../services/NoteEditor";
import { TemplateRenderError } from "../../services/TemplateStore";
import { RollbackReport } from "../modals/RollbackReport";
import type { Banner } from "./banners";
import type { SessionSetup } from "./session";

export interface SubmitOptions {
	allowDuplicate?: boolean;
	useDefault?: boolean;
	overwrite?: boolean;
}

/** `closed`: the form is gone; `stay`: keep it open, maybe with a banner or an error at the title. */
export type SubmitOutcome = { kind: "closed" } | { kind: "stay"; failure?: Banner; titleError?: string };

export interface SubmitDeps {
	app: App;
	creator: Pick<NoteCreator, "create">;
	editor: Pick<NoteEditor, "save" | "insertSentence">;
	data: () => ManabiData;
	saveData: () => Promise<void>;
	settings: Settings;
	setup: Pick<SessionSetup, "action" | "kind" | "spec" | "context" | "opened" | "targetPath" | "range">;
	values: () => Record<string, Value | undefined>;
	companions: () => KindRequest[];
	/** The duplicate shown was acknowledged ("Create anyway"). */
	acknowledged: () => boolean;
	updateCard: () => boolean;
	close: () => void;
	reload: () => void;
	resubmit: (opts: SubmitOptions) => void;
}

const STAY: SubmitOutcome = { kind: "stay" };
const CLOSED: SubmitOutcome = { kind: "closed" };

export function runSubmit(deps: SubmitDeps, opts: SubmitOptions): Promise<SubmitOutcome> {
	if (deps.setup.action === "insert") return insert(deps);
	if (deps.setup.action === "save") return save(deps, opts.overwrite === true);
	return create(deps, opts.useDefault === true);
}

export async function openPath(app: App, path: string): Promise<void> {
	const file = app.vault.getFileByPath(path);
	if (file) await app.workspace.getLeaf("tab").openFile(file);
}

// ── Create ─────────────────────────────────────────────────────────────

async function create(deps: SubmitDeps, useDefault: boolean): Promise<SubmitOutcome> {
	const kind = deps.setup.kind;
	if (kind === null) return STAY;
	const request: KindRequest = { kind: kind.id, values: deps.values(), context: deps.setup.context, companions: deps.companions() };
	const res = await deps.creator.create(request, { allowDuplicate: deps.acknowledged(), useDefaultTemplateOnce: useDefault });
	if (!res.ok) return { kind: "stay", failure: createFailure(deps, res, useDefault) };
	await created(deps, res.files, res.warnings);
	return CLOSED;
}

async function created(deps: SubmitDeps, files: TFile[], warnings: string[]): Promise<void> {
	const [primary, ...companions] = files;
	const name = primary?.basename ?? "the note";
	try {
		await remember(deps);
	} catch (e) {
		new Notice(`Created ${name}, but the last vocab type could not be saved: ${errorText(e)}`);
	}
	if (companions.length > 0) {
		const n = companions.length;
		new Notice(`Created ${name} and ${n} kanji note${n === 1 ? "" : "s"}: ${companions.map((f) => f.basename).join(", ")}.`);
	}
	for (const warning of warnings) new Notice(warning);
	deps.close();
	if (primary === undefined) return;
	try {
		await openCreated(deps, primary);
	} catch (e) {
		new Notice(`Created ${name}, but it could not be opened: ${errorText(e)}`);
	}
}

async function openCreated(deps: SubmitDeps, file: TFile): Promise<void> {
	const mode = deps.settings.openAfterCreate;
	if (mode !== "none") await deps.app.workspace.getLeaf(mode).openFile(file);
}

/** Remembered choices (AC-3.1 last vocab type) are saved only after a successful create. */
async function remember(deps: SubmitDeps): Promise<void> {
	const field = deps.setup.spec.fields.find((f) => f.type === "segmented" && f.remember === "lastVocabType");
	const value = field === undefined ? undefined : deps.values()[field.id];
	const type = VOCAB_TYPES.find((t) => t === value);
	const data = deps.data();
	if (type === undefined || data.ui.lastVocabType === type) return;
	data.ui.lastVocabType = type;
	await deps.saveData();
}

function createFailure(deps: SubmitDeps, res: Extract<CreateResult, { ok: false }>, usedDefault: boolean): Banner {
	const { error } = res;
	if (res.stage === "template") return templateBanner(deps, error, usedDefault);
	const open = (path: string) => void openPath(deps.app, path);
	if (error.code === "rollback-partial") {
		new RollbackReport(deps.app, { message: error.message, leftovers: res.leftovers, open }).open();
		return { tone: "error", message: `${error.message} Your input is kept.` };
	}
	return {
		tone: "error",
		message: `Could not create the note: ${error.message} Nothing was written; your input is kept.`,
		buttons: [{ label: "Retry", run: () => deps.resubmit({}) }],
	};
}

/**
 * A template error with its detail (which property, which value). After
 * "Use default once" failed as well it says so and offers nothing more:
 * the same default would fail again.
 */
function templateBanner(deps: SubmitDeps, error: ManabiError, usedDefault: boolean): Banner {
	const detail = error.detail ? ` ${error.detail}` : "";
	if (usedDefault) return { tone: "error", message: `The default template failed too: ${error.message}${detail} No note was created.` };
	const buttons: NonNullable<Banner["buttons"]> = [];
	if (error instanceof TemplateRenderError && error.source === "vault") {
		const path = error.path;
		buttons.push({ label: "Open template", run: () => void openPath(deps.app, path) });
	}
	buttons.push({ label: "Use default once", run: () => deps.resubmit({ useDefault: true }) });
	return { tone: "error", message: `${error.message}${detail} No note was created.`, buttons };
}

// ── Save ───────────────────────────────────────────────────────────────

async function save(deps: SubmitDeps, overwrite: boolean): Promise<SubmitOutcome> {
	const opened = deps.setup.opened;
	if (opened === null) return STAY;
	const res = await deps.editor.save(opened, deps.values(), { updateCard: deps.updateCard(), overwrite });
	if (res.ok) return closed(deps);
	if ("conflict" in res) return { kind: "stay", failure: conflictBanner(deps, res.conflict) };
	const { error } = res;
	if (error.code === "card-not-found" || error.code === "card-ambiguous") {
		new Notice(error.message);
		return closed(deps);
	}
	if (error.code === "path-blocked" || error.code === "path-invalid") return { kind: "stay", titleError: error.message };
	return { kind: "stay", failure: { tone: "error", message: `${error.message} Your input is kept.`, buttons: [{ label: "Retry", run: () => deps.resubmit({}) }] } };
}

function closed(deps: SubmitDeps): SubmitOutcome {
	deps.close();
	return CLOSED;
}

function conflictBanner(deps: SubmitDeps, keys: string[]): Banner {
	const label = (key: string) => deps.setup.spec.fields.find((f) => f.out?.property === key)?.label ?? key;
	const names = keys.map(label);
	const list = names.length <= 1 ? (names[0] ?? "A field") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
	return {
		tone: "warning",
		message: `${list} changed in the note since this form opened.`,
		buttons: [
			{ label: "Reload", run: () => deps.reload() },
			{ label: "Overwrite", style: "warning", run: () => deps.resubmit({ overwrite: true }) },
		],
	};
}

// ── Insert ─────────────────────────────────────────────────────────────

async function insert(deps: SubmitDeps): Promise<SubmitOutcome> {
	const path = deps.setup.targetPath ?? "";
	const editor = await editorFor(deps.app, path);
	if (editor === null) {
		new Notice(`“${path}” is no longer open. Open it and try again.`);
		return STAY;
	}
	if (deps.setup.range) editor.setSelection(deps.setup.range.from, deps.setup.range.to);
	deps.editor.insertSentence(editor, sentenceOutput(deps.values(), deps.settings));
	return closed(deps);
}

/** The editor of an open note; a deferred leaf showing it is loaded first. */
async function editorFor(app: App, path: string): Promise<Editor | null> {
	for (const leaf of app.workspace.getLeavesOfType("markdown")) {
		if (leaf.getViewState().state?.file !== path) continue;
		await leaf.loadIfDeferred();
		const view = leaf.view;
		if (view instanceof MarkdownView && view.file?.path === path) return view.editor;
	}
	return null;
}

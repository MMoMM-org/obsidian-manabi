/**
 * One open form (SDD User Interface & UX, Interaction Design: State; Runtime
 * View Primary Flow; Error Handling). Owns the core form store plus the
 * view-only flags `locked`, `touched`, `needsDupAck` and `plannedPath`, the
 * dynamic kanji toggles, the kanji meaning prefetch, banners and the submit
 * flow for create, edit and example-sentence mode. Services never see DOM.
 */

import { Platform, type App, type Component } from "obsidian";
import { createFormStore, type FormStore, type Schedule } from "../../core/form/store";
import type { ManabiData, Settings } from "../../core/settings";
import { errorText, sanitizeFileName } from "../../core/text";
import type { ContextNote, FieldDef, FormDraft, FormMode, FormState, IndexReader, KindRequest, Prompt, Provenance, TranslateAdapter, Value } from "../../core/types";
import { kanjiCompanionRequest } from "../../kinds/kanji";
import type { KindRegistry } from "../../kinds/registry";
import { PREVIEW_FIELD, TITLE_FIELD, textValue } from "../../kinds/shared";
import type { FormSpec, NoteKind } from "../../kinds/types";
import { KANJI_NOTE_FIELD_PREFIX, KEEP_FORMS_PROMPT, VOCAB_TYPE_FIELD } from "../../kinds/vocab";
import type { FolderRoles } from "../../services/FolderRoles";
import type { NoteCreator } from "../../services/NoteCreator";
import type { NoteEditor, OpenedNote } from "../../services/NoteEditor";
import { BannerList, type Banner } from "./banners";
import { duplicateNotice, findDuplicates, plannedPath, plannedPathText, sanitisedNameNote, type DuplicateNotice, type PlannedPath } from "./duplicates";
import { attachInputGuard, type GuardAction, type InputGuard } from "./input-guard";
import { KanjiPrefetch } from "./prefetch";
import { renderField, type FieldControl, type FieldContext, type FieldNote } from "./render";
import { openPath, runSubmit, type SubmitDeps, type SubmitOptions, type SubmitOutcome } from "./submit";

export interface FormServices {
	app: App;
	settings: () => Settings;
	data: () => ManabiData;
	saveData: () => Promise<void>;
	kinds: Pick<KindRegistry, "get">;
	index: IndexReader & { whenReady: () => Promise<void> };
	creator: Pick<NoteCreator, "create">;
	editor: Pick<NoteEditor, "open" | "save" | "insertSentence">;
	folders: Pick<FolderRoles, "resolve" | "findEntry">;
	translate: TranslateAdapter;
	/** Form-store timers; default: the active window's timers (popout-safe). Tests pass a fake. */
	schedule?: Schedule;
}

export interface EditorRange {
	from: { line: number; ch: number };
	to: { line: number; ch: number };
}

export interface SessionSetup {
	spec: FormSpec;
	/** null in example-sentence mode. */
	kind: NoteKind | null;
	mode: FormMode;
	/** What submit does. */
	action: "create" | "save" | "insert";
	heading: { title: string; sub: string };
	context: ContextNote | null;
	values: Record<string, Value | undefined>;
	source: Record<string, Provenance>;
	/** Restored dynamic toggle values (kanji companions). */
	dynamic: Record<string, boolean>;
	locked: ReadonlySet<string>;
	opened: OpenedNote | null;
	readOnly: boolean;
	restoreFailed: boolean;
	/** Edit / sentence: the note; sentence: the editor range to replace. */
	targetPath?: string;
	range?: EditorRange;
}

export interface SessionHost {
	owner: Component;
	contentEl: HTMLElement;
	close: () => void;
	saveLayout: () => void;
	reload: () => void;
	nextId: () => string;
}

export interface FormFlags {
	locked: string[];
	touched: string[];
	needsDupAck: boolean;
	plannedPath: string | null;
}

const KANJI_GROUP = "kanji-notes";
const SHORTCUT_MAC = "⌘↵";
const SHORTCUT_OTHER = "Ctrl+↵";
const RESTORE_FAILED = "This form can no longer be restored.";
const LOADING = "Loading index… The duplicate check runs once it is ready.";
const HANDSOFF = "This note is tagged handsoff. Manabi never changes it; the form is read-only.";
const FOCUSABLE = "input, select, textarea, [role=radio][tabindex='0']";

export function windowSchedule(): Schedule {
	return (fn, ms) => {
		const win = activeWindow;
		const id = win.setTimeout(fn, ms);
		return () => win.clearTimeout(id);
	};
}

function moreWord(label: string): string {
	const word = label.replace(/^Add /, "").replace(/ (line|preview)$/, "");
	return word === word.toUpperCase() ? word : word.toLowerCase();
}

export class FormSession {
	readonly title: string;
	private readonly store: FormStore;
	private readonly settings: Settings;
	private readonly owner: Component;
	private readonly controls = new Map<string, FieldControl>();
	private readonly dynamic = new Map<string, boolean>();
	private readonly touched = new Set<string>();
	private readonly prefetch: KanjiPrefetch;
	private readonly el: Record<"form" | "banners" | "kanji" | "kanjiList" | "saved" | "formsHead" | "formsGroup", HTMLElement>;
	private more: HTMLDetailsElement | null = null;
	private submitButton: HTMLButtonElement | null = null;
	private cancelButton: HTMLButtonElement | null = null;
	private dynamicIds = "";
	private touchAll = false;
	private ackSignature: string | null = null;
	private busy = false;
	private closed = false;
	private composing = false;
	/** Set by `layout()` in the constructor. */
	private guard: InputGuard | null = null;
	private failure: Banner | null = null;
	private prompt: Prompt | null = null;
	private titleError: string | null = null;
	private updateCard = false;
	private planned: PlannedPath | null = null;
	private notice: DuplicateNotice | null = null;
	private indexBroken = false;
	private bannerList: BannerList | null = null;

	constructor(
		private readonly host: SessionHost,
		private readonly services: FormServices,
		private readonly setup: SessionSetup,
	) {
		this.settings = services.settings();
		this.title = setup.heading.title;
		this.owner = host.owner;
		const schedule = services.schedule ?? windowSchedule();
		this.store = createFormStore({
			mode: setup.mode,
			fields: setup.spec.fields,
			settings: this.settings,
			ports: { translate: services.translate, settings: this.settings },
			index: services.index,
			context: setup.context,
			values: setup.values,
			source: setup.source,
			schedule,
		});
		for (const [id, v] of Object.entries(setup.dynamic)) this.dynamic.set(id, v);
		this.prefetch = new KanjiPrefetch({ translate: services.translate, settings: this.settings, schedule });
		this.el = this.layout(schedule);
		this.store.subscribe(() => this.changed());
		if (services.index.state !== "ready") void services.index.whenReady().then(() => this.refresh(), (e: unknown) => this.indexFailed(e));
		this.refresh();
	}

	// ── Public ──────────────────────────────────────────────────────────

	/** A keydown Obsidian's keymap routed to the form's view scope (Mod+Enter); true when the form acted on it. */
	handleShortcut(e: KeyboardEvent): boolean {
		return this.guard?.handleKey(e) ?? false;
	}

	focusFirst(): void {
		const first = this.controls.get(TITLE_FIELD) ?? [...this.controls.values()].find((c) => c.focusTarget() !== null);
		first?.focusTarget()?.focus();
	}

	draft(): FormDraft {
		const context = this.setup.context;
		const draft = this.store.toDraft({
			specId: this.setup.spec.id,
			context: context === null ? {} : context.kind === "chapter" ? { chapterPath: context.path } : { bookPath: context.path },
			...(this.setup.targetPath !== undefined ? { targetPath: this.setup.targetPath } : {}),
		});
		for (const [id, v] of this.dynamic) draft.values[id] = v;
		return draft;
	}

	flags(): FormFlags {
		return {
			locked: [...this.setup.locked],
			touched: [...this.touched],
			needsDupAck: this.needsDupAck(),
			plannedPath: this.planned === null ? null : plannedPathText(this.planned),
		};
	}

	dispose(): void {
		this.closed = true;
		this.store.dispose();
		this.prefetch.dispose();
	}

	private indexFailed(e: unknown): void {
		this.failure = { tone: "error", message: `The index could not be built: ${errorText(e)}` };
		this.indexBroken = true;
		this.refresh();
	}

	// ── Layout ──────────────────────────────────────────────────────────

	private layout(schedule: Schedule): FormSession["el"] {
		const root = this.host.contentEl;
		root.empty();
		root.addClass("mnb-form-view");
		const form = root.createDiv({ cls: "mnb-form" });
		const h1 = form.createEl("h1", { text: this.setup.heading.title });
		if (this.setup.heading.sub !== "") h1.createEl("small", { text: this.setup.heading.sub });
		this.renderContextChip(form);
		const banners = form.createDiv({ cls: "mnb-banners" });
		this.bannerList = new BannerList(banners, this.owner);
		const main = form.createDiv({ cls: "mnb-group mnb-group-main" });
		const formsHead = form.createDiv({ cls: "mnb-group-heading" });
		const formsGroup = form.createDiv({ cls: "mnb-group mnb-group-forms mnb-forms-grid" });
		const advanced = this.renderMore(form);
		const ctx = this.fieldContext();
		for (const field of this.setup.spec.fields) {
			const parent = field.group === "forms" ? formsGroup : field.group === "advanced" ? advanced : main;
			this.controls.set(field.id, renderField(parent, field, ctx));
		}
		const kanji = this.renderKanjiGroup(main);
		this.renderUpdateCard(main);
		const saved = form.createDiv({ cls: "mnb-saved" });
		this.renderActions(root);
		this.guard = attachInputGuard({ root, owner: this.owner, schedule, onComposing: (c) => this.onComposing(c), onAction: (a, t) => this.onAction(a, t) });
		return { form, banners, kanji, kanjiList: kanji.querySelector<HTMLElement>(".mnb-kanji-list") ?? kanji, saved, formsHead, formsGroup };
	}

	private fieldContext(): FieldContext {
		return {
			owner: this.owner,
			idFor: this.idFor(),
			onInput: (id, v) => this.onInput(id, v),
			onBlur: (id) => this.onBlur(id),
			state: () => this.state(),
			index: this.services.index,
			settings: this.settings,
			composing: () => this.composing,
		};
	}

	private idFor(): (id: string) => string {
		const prefix = this.host.nextId();
		return (id) => `${prefix}-${id}`;
	}

	private renderContextChip(form: HTMLElement): void {
		const ctx = this.setup.context;
		if (ctx === null || this.setup.kind?.context.inherit !== true) return;
		const chip = form.createDiv().createSpan({ cls: "mnb-context-chip", text: "Context " });
		chip.createEl("b", { text: ctx.title });
		chip.appendText(" 🔒");
	}

	private renderMore(form: HTMLElement): HTMLElement {
		const more = form.createEl("details", { cls: "mnb-more" });
		more.open = !Platform.isMobile;
		more.createEl("summary", { text: "More" });
		this.more = more;
		return more.createDiv({ cls: "mnb-group mnb-group-advanced" });
	}

	private renderKanjiGroup(main: HTMLElement): HTMLElement {
		const row = main.createDiv({ cls: "mnb-row", attr: { "data-field": KANJI_GROUP } });
		row.createDiv({ cls: "mnb-label", text: "Kanji notes" });
		const control = row.createDiv({ cls: "mnb-control" });
		control.createDiv({ cls: "mnb-kanji-list" });
		control.createDiv({ cls: "mnb-help", text: "Only kanji without a note are listed." });
		row.hidden = true;
		return row;
	}

	private renderUpdateCard(main: HTMLElement): void {
		if (this.setup.mode !== "edit" || this.setup.kind?.flashcard === undefined || !this.settings.flashcards.enabled) return;
		const row = main.createDiv({ cls: "mnb-row mnb-row-toggle", attr: { "data-field": "update-card" } });
		row.createDiv({ cls: "mnb-label", text: "Flashcard" });
		const control = row.createDiv({ cls: "mnb-control" });
		const id = `${this.host.nextId()}-update-card`;
		const label = control.createEl("label", { cls: "mnb-check mnb-target", attr: { for: id } });
		const box = label.createEl("input", { type: "checkbox", attr: { id } });
		label.appendText("Also update flashcard line");
		box.disabled = this.setup.readOnly;
		control.createDiv({ cls: "mnb-help", text: "Only properties change unless this is ticked. Review data (<!--SR:…-->) is kept." });
		this.owner.registerDomEvent(box, "change", () => (this.updateCard = box.checked));
	}

	private renderActions(root: HTMLElement): void {
		const bar = root.createDiv({ cls: "mnb-form-actions" });
		this.cancelButton = bar.createEl("button", { text: "Cancel", cls: "mnb-target", attr: { type: "button" } });
		const label = { create: "Create", save: "Save", insert: "Insert" }[this.setup.action];
		this.submitButton = bar.createEl("button", { text: label, cls: "mod-cta mnb-target", attr: { type: "button" } });
		this.submitButton.createEl("kbd", { text: Platform.isMacOS ? SHORTCUT_MAC : SHORTCUT_OTHER });
		this.owner.registerDomEvent(this.cancelButton, "click", () => this.cancel());
		this.owner.registerDomEvent(this.submitButton, "click", () => void this.submit());
	}

	// ── Input ───────────────────────────────────────────────────────────

	private onInput(id: string, value: Value | undefined): void {
		if (this.setup.readOnly) return;
		const prev = this.store.state().values[id];
		this.touched.add(id);
		if (id === TITLE_FIELD) this.titleError = null;
		this.store.set(id, value);
		const prompt = this.setup.kind?.hooks?.onChange?.(id, prev, value, this.store.state()) ?? null;
		if (prompt !== null) {
			this.prompt = prompt;
			this.refresh();
		}
	}

	private onBlur(id: string): void {
		if (this.touched.has(id)) return;
		this.touched.add(id);
		this.refresh();
	}

	private onComposing(composing: boolean): void {
		this.composing = composing;
		this.store.setComposing(composing);
	}

	private onAction(action: GuardAction, target: HTMLElement): void {
		if (action === "submit") void this.submit();
		else if (action === "cancel") this.cancel();
		else this.focusNext(target);
	}

	private focusNext(target: HTMLElement): void {
		const all = [...this.el.form.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => this.focusable(el));
		const at = all.findIndex((el) => el === target || el.contains(target));
		all[at + 1]?.focus();
	}

	private focusable(el: HTMLElement): boolean {
		if ((el as HTMLInputElement).disabled || el.closest("[hidden]") !== null) return false;
		const details = el.closest("details");
		return details === null || details.open;
	}

	private changed(): void {
		this.refresh();
		this.host.saveLayout();
	}

	// ── State ───────────────────────────────────────────────────────────

	/** Store state plus the dynamic toggles, for hooks and suggestions. */
	private state(): FormState {
		const s = this.store.state();
		return { ...s, values: { ...s.values, ...Object.fromEntries(this.dynamic) } };
	}

	private needsDupAck(): boolean {
		return this.notice !== null && this.notice.createAnyway && this.ackSignature !== this.notice.signature;
	}

	private canSubmit(): boolean {
		if (this.busy || this.closed || this.setup.readOnly || !this.store.canSubmit()) return false;
		if (this.notice !== null && (!this.notice.createAnyway || this.needsDupAck())) return false;
		return this.planned === null || (this.planned.error === null && this.planned.name !== null);
	}

	// ── Refresh ─────────────────────────────────────────────────────────

	private refresh(): void {
		if (this.closed) return;
		const s = this.state();
		this.syncKanji(s);
		this.computeChecks(s);
		for (const [id, control] of this.controls) this.updateControl(id, control);
		this.bannerList?.render(this.banners());
		this.renderSaved();
		this.renderGroups(s);
		this.prefetch.track(this.tickedKanji());
		if (this.cancelButton) this.cancelButton.disabled = this.busy;
		if (this.submitButton) this.submitButton.disabled = !this.canSubmit();
	}

	private computeChecks(s: FormState): void {
		const kind = this.setup.kind;
		const create = this.setup.mode === "create" && kind !== null && this.setup.action === "create";
		this.notice = create ? duplicateNotice(kind, s.values, findDuplicates(kind, s.values, this.services.index)) : null;
		this.planned = create ? plannedPath(kind, s.values, this.setup.context, this.services.folders) : null;
	}

	private updateControl(id: string, control: FieldControl): void {
		control.update({
			value: this.store.state().values[id],
			flags: this.store.flags(id),
			showError: this.touchAll || this.touched.has(id),
			locked: this.setup.locked.has(id),
			readOnly: this.setup.readOnly,
			note: id === TITLE_FIELD ? this.titleNote() : null,
		});
	}

	private titleNote(): FieldNote | null {
		const title = textValue(this.store.state().values[TITLE_FIELD]);
		if (this.titleError !== null) return { text: this.titleError, tone: "error" };
		if (this.setup.mode === "create") {
			const note = this.setup.kind?.filename === undefined ? null : sanitisedNameNote(title);
			return note === null ? null : { text: note, tone: "warn" };
		}
		const before = textValue(this.setup.opened?.values[TITLE_FIELD]);
		if (this.setup.opened === null) return null;
		if (title === before || title === "") return { text: "Changing the word renames the note; links are updated.", tone: "help" };
		const clean = sanitizeFileName(title);
		return { text: `Saving renames the note to ${clean.ok ? clean.value : title}.md; links to it are updated.`, tone: "warn" };
	}

	private banners(): Banner[] {
		const out: Banner[] = [];
		if (this.setup.restoreFailed) out.push({ tone: "info", message: RESTORE_FAILED });
		if (this.setup.readOnly) out.push({ tone: "info", message: HANDSOFF });
		if (this.setup.action === "create" && this.setup.kind !== null && this.services.index.state !== "ready" && !this.indexBroken) out.push({ tone: "info", message: LOADING });
		if (this.notice !== null) out.push(this.duplicateBanner(this.notice));
		if (this.prompt !== null) out.push(this.promptBanner(this.prompt));
		if (this.failure !== null) out.push(this.failure);
		return out;
	}

	private duplicateBanner(notice: DuplicateNotice): Banner {
		const buttons: Banner["buttons"] = [{ label: "Open existing", run: () => void this.openExisting() }];
		if (notice.createAnyway) buttons.push({ label: "Create anyway", style: "warning", run: () => void this.submit({ allowDuplicate: true }) });
		return { tone: "warning", message: notice.message, buttons };
	}

	private promptBanner(prompt: Prompt): Banner {
		return {
			tone: "warning",
			message: prompt.message,
			buttons: prompt.choices.map((c) => ({ label: c.label, style: c.id === "remove" ? "warning" : undefined, run: () => this.answerPrompt(prompt, c.id) })),
		};
	}

	private answerPrompt(prompt: Prompt, choice: string): void {
		this.prompt = null;
		if (prompt.id === KEEP_FORMS_PROMPT && choice === "remove") {
			for (const [id, control] of this.controls) {
				if (control.field.group === "forms" && !this.store.flags(id).visible) this.store.set(id, undefined);
			}
		}
		this.refresh();
	}

	private renderSaved(): void {
		const saved = this.el.saved;
		const show = this.planned !== null && !this.setup.spec.fields.some((f) => f.id === PREVIEW_FIELD);
		saved.hidden = !show;
		if (!show || this.planned === null) return;
		saved.empty();
		if (this.planned.error !== null) saved.setText(this.planned.error);
		else {
			saved.appendText("Saved as ");
			saved.createEl("code", { text: plannedPathText(this.planned) });
		}
	}

	private renderGroups(s: FormState): void {
		const words = [...this.controls.values()]
			.filter((c) => c.field.group === "advanced" && this.store.flags(c.field.id).visible && c.field.type !== "readonly")
			.map((c) => moreWord(c.field.label));
		if (this.more) {
			this.more.hidden = words.length === 0;
			const summary = this.more.querySelector("summary");
			summary?.setText(`More (${words.join(", ")})`);
		}
		const forms = [...this.controls.values()].filter((c) => c.field.group === "forms" && this.store.flags(c.field.id).visible).length;
		this.el.formsHead.hidden = forms === 0;
		this.el.formsGroup.hidden = forms === 0;
		this.el.formsHead.setText(`${this.typeLabel(s)} forms (${forms}) · several variants separated by commas`);
	}

	private typeLabel(s: FormState): string {
		const field = this.setup.spec.fields.find((f) => f.id === VOCAB_TYPE_FIELD);
		const value = s.values[VOCAB_TYPE_FIELD];
		return field?.type === "segmented" ? (field.options.find((o) => o.value === value)?.label ?? "") : "";
	}

	// ── Kanji companions ────────────────────────────────────────────────

	private syncKanji(s: FormState): void {
		const fields = this.setup.spec.dynamicFields?.(s, this.services.index) ?? [];
		const ids = fields.map((f) => f.id).join("\n");
		this.el.kanji.hidden = fields.length === 0;
		if (ids === this.dynamicIds) return;
		this.dynamicIds = ids;
		this.el.kanjiList.empty();
		const prefix = this.host.nextId();
		for (const field of fields) this.renderToggle(field, `${prefix}-${field.id}`);
	}

	private renderToggle(field: FieldDef, id: string): void {
		const label = this.el.kanjiList.createEl("label", { cls: "mnb-check mnb-target", attr: { for: id } });
		const box = label.createEl("input", { type: "checkbox", attr: { id } });
		box.checked = this.dynamic.get(field.id) === true;
		label.appendText(field.label);
		this.owner.registerDomEvent(box, "change", () => {
			this.dynamic.set(field.id, box.checked);
			this.touched.add(field.id);
			this.changed();
		});
	}

	private tickedKanji(): string[] {
		return [...this.dynamic].filter(([id, on]) => on && id.startsWith(KANJI_NOTE_FIELD_PREFIX)).map(([id]) => id.slice(KANJI_NOTE_FIELD_PREFIX.length));
	}

	private companions(kind: NoteKind): KindRequest[] {
		const requests = kind.hooks?.companions?.(this.state(), this.services.index) ?? [];
		return requests.map((c) => {
			const char = textValue(c.values[TITLE_FIELD]);
			return c.kind === "kanji" ? kanjiCompanionRequest(char, c.context, this.prefetch.suggestion(char)) : c;
		});
	}

	// ── Submit ──────────────────────────────────────────────────────────

	private cancel(): void {
		if (this.busy) return;
		this.host.close();
	}

	async submit(opts: SubmitOptions = {}): Promise<void> {
		if (this.busy || this.closed) return;
		this.touchAll = true;
		if (opts.allowDuplicate === true && this.notice !== null) this.ackSignature = this.notice.signature;
		this.refresh();
		if (!this.canSubmit()) return;
		this.busy = true;
		this.failure = null;
		this.refresh();
		try {
			this.apply(await runSubmit(this.submitDeps(), opts));
		} catch (e) {
			this.failure = { tone: "error", message: `Something went wrong: ${errorText(e)} Your input is kept.` };
		} finally {
			this.busy = false;
			this.refresh();
		}
	}

	private apply(outcome: SubmitOutcome): void {
		if (outcome.kind !== "stay") return;
		this.failure = outcome.failure ?? null;
		if (outcome.titleError !== undefined) this.titleError = outcome.titleError;
	}

	private submitDeps(): SubmitDeps {
		const { services } = this;
		return {
			app: services.app,
			creator: services.creator,
			editor: services.editor,
			data: services.data,
			saveData: services.saveData,
			settings: this.settings,
			setup: this.setup,
			values: () => ({ ...this.store.state().values }),
			companions: () => (this.setup.kind === null ? [] : this.companions(this.setup.kind)),
			acknowledged: () => this.notice !== null && this.ackSignature === this.notice.signature,
			updateCard: () => this.updateCard,
			close: () => this.host.close(),
			reload: () => this.host.reload(),
			resubmit: (opts) => void this.submit(opts),
		};
	}

	private async openExisting(): Promise<void> {
		const path = this.notice?.existing.path;
		if (path === undefined) return;
		this.host.close();
		await openPath(this.services.app, path);
	}
}

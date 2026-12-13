/**
 * Interaction with ambiguous automatic links (spec 005 SDD, ADR-4): the
 * renderers (Live Preview, Reading view) route DOM events of
 * `a.mnb-auto-link.mnb-ambiguous` to one `TargetController`, which
 *
 * - opens the primary target on click / Enter (new tab with Mod or middle button);
 * - shows a floating `TargetStrip` above the word (below without room) on
 *   pointer enter, or after a 500 ms touch/pen hold or a touch `contextmenu`;
 *   a hold swallows the click that follows it; after a touch/pen pointerdown,
 *   pointer enter/leave (the browser's compatibility mouseover/mouseout) are
 *   ignored until a mouse pointer moves or presses again;
 * - hides the strip 300 ms after the pointer left the word, the strip and the
 *   strip's page preview (one hover area, or Obsidian moves the orphaned
 *   popover to the top-left corner), and at once on scroll, Escape, outside
 *   pointerdown, composition start or `hideStrip()`;
 * - shows a `Menu` of the targets on a desktop right-click, and at the term
 *   at the cursor for the "Show all targets of the link at the cursor"
 *   command (`registerTargetCommand`, ADR-6); the menu gives focus back to
 *   the editor or the link when it closes.
 *
 * Strip entries are links of their own: hover asks Page preview for the entry
 * (`hover-link`, source `TARGETS_HOVER_SOURCE`, the strip as hover parent),
 * click opens it. At most one strip is visible per controller; its element is
 * created once per document (popout windows) and reused.
 */

import { EditorView } from "@codemirror/view";
import {
	Component,
	Keymap,
	MarkdownView,
	Menu,
	Notice,
	type Editor,
	type HoverParent,
	type HoverPopover,
	type MarkdownFileInfo,
	type PaneType,
	type Plugin,
	type TFile,
	type Workspace,
} from "obsidian";
import { typedTargets, type TypedTarget } from "../core/linker/wordType";
import { linkTextOf, targetsOf } from "./autoLink";
import { autoLinksOnLine, type LinkerFeed } from "./linker-cm6";

/** Page-preview hover source of strip entries; previews without Mod by default. */
export const TARGETS_HOVER_SOURCE = "manabi-targets";
/** Its name in Settings → Page preview. */
export const TARGETS_HOVER_DISPLAY = "Manabi link targets";

export const SHOW_TARGETS_COMMAND_ID = "show-link-targets";
export const SHOW_TARGETS_COMMAND_NAME = "Show all targets of the link at the cursor";
export const NO_LINK_AT_CURSOR = "No automatic link at the cursor.";

export const STRIP_HIDE_DELAY_MS = 300;
export const LONG_PRESS_MS = 500;
export const LONG_PRESS_SLOP_PX = 10;
/** Distance between word and strip, and the strip's left shift (mockup `.strip`). */
const STRIP_GAP_PX = 4;
const STRIP_LEFT_SHIFT_PX = 6;

const STRIP_CLASS = "mnb-target-strip";
const ENTRY_CLASS = "mnb-target-entry";
const ENTRY_NUMBER_CLASS = "mnb-target-entry-number";
const ENTRY_KIND_CLASS = "mnb-target-entry-kind";

/** What the renderer knows about the note an ambiguous link sits in. */
export interface TargetHost {
	workspace: Workspace;
	/** Path of the note the link is drawn in; resolves link text. */
	sourcePath: string;
	/** The view's hover parent (editor info / Reading view); for previews outside the strip. */
	hoverParent: HoverParent;
	/** True while an input method composes in the view; no strip then. Default: never. */
	isComposing?: () => boolean;
	/** Gives focus back when the target menu closes (Live Preview: the editor). Default: the link itself. */
	restoreFocus?: () => void;
}

/** A menu position in a given (popout) document. */
export interface MenuPosition {
	x: number;
	y: number;
	doc: Document;
}

type DocListener = [type: string, listener: (event: Event) => void];

function isNode(target: EventTarget | null): target is Node {
	return target !== null && "nodeType" in target;
}

function isMiddleButton(event: Event): boolean {
	return "button" in event && event.button === 1;
}

/** `openLinkText`'s `newLeaf` for a click or key event. */
function newLeafOf(event: MouseEvent | KeyboardEvent): PaneType | boolean {
	return Keymap.isModEvent(event) || (isMiddleButton(event) ? "tab" : false);
}

function titleOf(path: string): string {
	const name = path.slice(path.lastIndexOf("/") + 1);
	return name.replace(/\.md$/i, "");
}

/**
 * A target's kind as the strip and the menu show it: "vocab · <type>" for a
 * vocab target with a word type, "other" included (spec 006 SDD-7); else the kind.
 */
function kindLabelOf(target: TypedTarget): string {
	return target.wordType === null ? target.kind : `${target.kind} · ${target.wordType}`;
}

/** A target as the menu shows it: "n title · kind" (the strip's entry text with spaces). */
function menuTitleOf(number: number, target: TypedTarget): string {
	return `${number} ${titleOf(target.path)} · ${kindLabelOf(target)}`;
}

function isComposing(host: TargetHost): boolean {
	return host.isComposing?.() ?? false;
}

/**
 * The top edge of the view showing `link`, in viewport pixels. `.view-content`
 * holds both the Live Preview scroller (`.cm-scroller`) and the Reading view
 * (`.markdown-preview-view`) below the tab and view headers, in the main window
 * and in popouts alike; outside a view (e.g. a hover preview) the window's top.
 */
function visibleTopOf(link: HTMLElement): number {
	return link.closest(".view-content")?.getBoundingClientRect().top ?? 0;
}

interface ShownStrip {
	link: HTMLElement;
	el: HTMLElement;
	doc: Document;
	win: Window;
	listeners: DocListener[];
}

/** The floating list of an ambiguous link's targets; the hover parent of their previews. */
export class TargetStrip implements HoverParent {
	hoverPopover: HoverPopover | null = null;
	private readonly elements = new WeakMap<Document, HTMLElement>();
	private shown: ShownStrip | null = null;
	private hideTimer: number | null = null;

	/** The word whose strip is visible; null while hidden. */
	get link(): HTMLElement | null {
		return this.shown?.link ?? null;
	}

	show(link: HTMLElement, targets: readonly TypedTarget[], host: TargetHost): void {
		this.hide();
		const doc = link.doc;
		const win = link.win;
		const el = this.elementFor(doc);
		el.empty();
		targets.forEach((target, i) => this.addEntry(el, i + 1, target, host));
		// Back to the stylesheet's origin, so place() measures the strip unclipped.
		el.setCssStyles({ top: "", left: "" });
		doc.body.appendChild(el);
		this.place(el, link, win);

		const listeners: DocListener[] = [
			["mouseover", (e) => this.onPointerOver(e)],
			["pointerdown", (e) => this.onOutside(e)],
			["scroll", (e) => this.onOutside(e)],
			["keydown", (e) => {
				if ((e as KeyboardEvent).key === "Escape") this.hide();
			}],
			["compositionstart", () => this.hide()],
		];
		for (const [type, listener] of listeners) doc.addEventListener(type, listener, true);
		this.shown = { link, el, doc, win, listeners };
	}

	/** Hide after the grace period unless the pointer comes back to the word, strip or preview. */
	scheduleHide(): void {
		const shown = this.shown;
		if (shown === null || this.hideTimer !== null) return;
		this.hideTimer = shown.win.setTimeout(() => {
			this.hideTimer = null;
			this.hide();
		}, STRIP_HIDE_DELAY_MS);
	}

	cancelHide(): void {
		if (this.hideTimer === null) return;
		this.shown?.win.clearTimeout(this.hideTimer);
		this.hideTimer = null;
	}

	hide(): void {
		this.cancelHide();
		const shown = this.shown;
		if (shown === null) return;
		this.shown = null;
		for (const [type, listener] of shown.listeners) shown.doc.removeEventListener(type, listener, true);
		shown.el.detach();
		const popover = this.hoverPopover;
		this.hoverPopover = null;
		// Its anchor (an entry) is gone: close it rather than leave it orphaned.
		popover?.unload();
	}

	/** The strip element of `doc`, created in its body on first use (popout windows get their own). */
	private elementFor(doc: Document): HTMLElement {
		const existing = this.elements.get(doc);
		if (existing !== undefined) return existing;
		const el = doc.body.createDiv({ cls: STRIP_CLASS });
		this.elements.set(doc, el);
		return el;
	}

	private addEntry(el: HTMLElement, number: number, target: TypedTarget, host: TargetHost): void {
		const linktext = linkTextOf(target.path);
		const entry = el.createEl("a", { cls: ENTRY_CLASS, attr: { "data-href": linktext } });
		entry.createSpan({ cls: ENTRY_NUMBER_CLASS, text: String(number) });
		entry.appendText(`${titleOf(target.path)} `);
		entry.createSpan({ cls: ENTRY_KIND_CLASS, text: `· ${kindLabelOf(target)}` });

		entry.addEventListener("mouseover", (event) => {
			host.workspace.trigger("hover-link", {
				event,
				source: TARGETS_HOVER_SOURCE,
				hoverParent: this,
				targetEl: entry,
				linktext,
				sourcePath: host.sourcePath,
			});
		});
		const open = (event: MouseEvent): void => {
			event.preventDefault();
			this.hide();
			void host.workspace.openLinkText(linktext, host.sourcePath, newLeafOf(event));
		};
		entry.addEventListener("click", open);
		entry.addEventListener("auxclick", (event) => {
			if (isMiddleButton(event)) open(event);
		});
	}

	/** Above the word, below it when there is no room in its view (SDD AC-2.2); inside the window horizontally. */
	private place(el: HTMLElement, link: HTMLElement, win: Window): void {
		const word = link.getBoundingClientRect();
		const size = el.getBoundingClientRect();
		const above = word.top - size.height - STRIP_GAP_PX;
		const top = above >= visibleTopOf(link) ? above : word.bottom + STRIP_GAP_PX;
		const maxLeft = Math.max(0, win.innerWidth - size.width);
		const left = Math.min(Math.max(0, word.left - STRIP_LEFT_SHIFT_PX), maxLeft);
		el.setCssStyles({ top: `${top}px`, left: `${left}px` });
	}

	private inHoverArea(target: EventTarget | null): boolean {
		const shown = this.shown;
		if (shown === null || !isNode(target)) return false;
		return shown.link.contains(target) || this.inStripOrPreview(target);
	}

	private inStripOrPreview(target: EventTarget | null): boolean {
		if (!isNode(target) || this.shown === null) return false;
		return this.shown.el.contains(target) || (this.hoverPopover?.hoverEl.contains(target) ?? false);
	}

	private onPointerOver(event: Event): void {
		if (this.inHoverArea(event.target)) this.cancelHide();
		else this.scheduleHide();
	}

	private onOutside(event: Event): void {
		if (!this.inStripOrPreview(event.target)) this.hide();
	}
}

interface LongPress {
	link: HTMLElement;
	host: TargetHost;
	doc: Document;
	win: Window;
	timer: number;
	listeners: DocListener[];
}

/**
 * Armed by a touch/pen pointerdown; a mouse pointer event in `doc` disarms it.
 * No timeout: on a touch-only device the guard stays armed until a mouse is used.
 */
interface TouchGuard {
	doc: Document;
	listeners: DocListener[];
}

/** Routes the events of ambiguous links; one per plugin, hides on unload. */
export class TargetController extends Component {
	readonly strip = new TargetStrip();
	private press: LongPress | null = null;
	/** Set while the last pointer on an ambiguous link was touch or pen: hover events are compatibility events then. */
	private touchGuard: TouchGuard | null = null;
	/** The link whose next click a long-press consumed. */
	private swallowClickOn: HTMLElement | null = null;
	/** The target menu on screen; null once it closed. */
	private openMenu: Menu | null = null;

	/** Open the primary target (click, middle click, Enter). */
	open(link: HTMLElement, host: TargetHost, event: MouseEvent | KeyboardEvent): void {
		if (this.swallowClickOn === link && "button" in event) {
			this.swallowClickOn = null;
			event.preventDefault();
			return;
		}
		const primary = targetsOf(link)?.[0];
		const linktext = primary === undefined ? link.getAttribute("data-href") : linkTextOf(primary.path);
		if (linktext === null || linktext === "") return;
		event.preventDefault();
		this.hideStrip();
		void host.workspace.openLinkText(linktext, host.sourcePath, newLeafOf(event));
	}

	/** Desktop hover: show the strip for `link`. */
	pointerEnter(link: HTMLElement, host: TargetHost): void {
		if (this.touchGuard !== null) return;
		if (this.strip.link === link) {
			this.strip.cancelHide();
			return;
		}
		this.showStrip(link, host);
	}

	/** The pointer left the word: hide after the grace period. */
	pointerLeave(link: HTMLElement): void {
		if (this.touchGuard === null && this.strip.link === link) this.strip.scheduleHide();
	}

	/** Touch (Android long-press): the strip; mouse: the target menu (ambiguous links only). */
	contextMenu(link: HTMLElement, host: TargetHost, event: MouseEvent): void {
		const touch = this.isTouch(event) || this.press?.link === link;
		if (!touch) {
			this.showMenuAtMouse(link, host, event);
			return;
		}
		event.preventDefault();
		this.cancelPress();
		this.showAfterLongPress(link, host);
	}

	/** Long-press start for touch and pen pointers; any pointerdown ends a pending click swallow. */
	pointerDown(link: HTMLElement, host: TargetHost, event: PointerEvent): void {
		this.swallowClickOn = null;
		this.cancelPress();
		if (!this.isTouch(event)) {
			this.disarmTouchGuard();
			return;
		}
		this.armTouchGuard(link.doc);
		if (isComposing(host)) return;
		const doc = link.doc;
		const win = link.win;
		const { clientX: x, clientY: y, pointerId } = event;
		const listeners: DocListener[] = [
			["pointermove", (e) => {
				const move = e as PointerEvent;
				if (move.pointerId !== pointerId) return;
				if (Math.hypot(move.clientX - x, move.clientY - y) > LONG_PRESS_SLOP_PX) this.cancelPress();
			}],
			["pointerup", () => this.cancelPress()],
			["pointercancel", () => this.cancelPress()],
		];
		for (const [type, listener] of listeners) doc.addEventListener(type, listener, true);
		const timer = win.setTimeout(() => {
			this.cancelPress();
			this.showAfterLongPress(link, host);
		}, LONG_PRESS_MS);
		this.press = { link, host, doc, win, timer, listeners };
	}

	/** Hide at once: document change, scroll, linker change, unload. */
	hideStrip(): void {
		this.cancelPress();
		this.strip.hide();
	}

	onunload(): void {
		this.hideStrip();
		this.openMenu?.hide();
		this.disarmTouchGuard();
		this.swallowClickOn = null;
	}

	/** The target menu at `position`; closing it calls `host.restoreFocus`. */
	showMenuAt(targets: readonly TypedTarget[], host: TargetHost, position: MenuPosition): void {
		this.hideStrip();
		this.targetMenu(targets, host, () => host.restoreFocus?.()).showAtPosition({ x: position.x, y: position.y }, position.doc);
	}

	/**
	 * Desktop right-click: the target menu instead of Obsidian's editor menu.
	 * A single-target link is no ambiguous anchor (no `targetsOf`): the
	 * right-click stays Obsidian's.
	 */
	private showMenuAtMouse(link: HTMLElement, host: TargetHost, event: MouseEvent): void {
		const targets = targetsOf(link);
		if (targets === null) return;
		event.preventDefault();
		event.stopPropagation();
		this.hideStrip();
		const restoreFocus = host.restoreFocus ?? (() => link.focus({ preventScroll: true }));
		this.targetMenu(targets, host, restoreFocus).showAtMouseEvent(event);
	}

	/**
	 * A new target menu; the one still open closes first. Obsidian closes a
	 * menu on a window contextmenu (which the right-click handler stops) and
	 * keeps hotkeys working while one is open, so menus would stack and
	 * Escape close only the top one.
	 */
	private targetMenu(targets: readonly TypedTarget[], host: TargetHost, restoreFocus: () => void): Menu {
		this.openMenu?.hide();
		const menu = new Menu();
		this.openMenu = menu;
		targets.forEach((target, i) => {
			menu.addItem((item) =>
				item.setTitle(menuTitleOf(i + 1, target)).onClick((evt) => {
					void host.workspace.openLinkText(linkTextOf(target.path), host.sourcePath, newLeafOf(evt));
				}),
			);
		});
		menu.onHide(() => {
			if (this.openMenu === menu) this.openMenu = null;
			restoreFocus();
		});
		return menu;
	}

	private showStrip(link: HTMLElement, host: TargetHost): boolean {
		const targets = targetsOf(link);
		if (targets === null || isComposing(host)) return false;
		this.strip.show(link, targets, host);
		return true;
	}

	private showAfterLongPress(link: HTMLElement, host: TargetHost): void {
		if (this.showStrip(link, host)) this.swallowClickOn = link;
	}

	private isTouch(event: MouseEvent): boolean {
		const type = (event as Partial<PointerEvent>).pointerType;
		return type === "touch" || type === "pen";
	}

	/**
	 * Compatibility mouse events carry no pointer type, so they are told apart
	 * by what came before: a real mouse fires `pointermove`/`pointerdown` of
	 * type "mouse" before its mouseover, a touch or pen never does.
	 */
	private armTouchGuard(doc: Document): void {
		if (this.touchGuard?.doc === doc) return;
		this.disarmTouchGuard();
		const onMouse = (e: Event): void => {
			if ((e as Partial<PointerEvent>).pointerType === "mouse") this.disarmTouchGuard();
		};
		const listeners: DocListener[] = [
			["pointermove", onMouse],
			["pointerdown", onMouse],
		];
		for (const [type, listener] of listeners) doc.addEventListener(type, listener, true);
		this.touchGuard = { doc, listeners };
	}

	private disarmTouchGuard(): void {
		const guard = this.touchGuard;
		if (guard === null) return;
		this.touchGuard = null;
		for (const [type, listener] of guard.listeners) guard.doc.removeEventListener(type, listener, true);
	}

	private cancelPress(): void {
		const press = this.press;
		if (press === null) return;
		this.press = null;
		press.win.clearTimeout(press.timer);
		for (const [type, listener] of press.listeners) press.doc.removeEventListener(type, listener, true);
	}
}

interface CursorEditor {
	view: MarkdownView;
	cm: EditorView;
	file: TFile;
}

/** The CM6 editor of a Markdown view in Live Preview or source mode whose note gets automatic links. */
function linkedEditor(ctx: MarkdownView | MarkdownFileInfo, linker: LinkerFeed): CursorEditor | null {
	if (!(ctx instanceof MarkdownView) || ctx.getMode() !== "source") return null;
	const file = ctx.file;
	if (file === null) return null;
	const el = ctx.contentEl.querySelector<HTMLElement>(".cm-editor");
	const cm = el === null ? null : EditorView.findFromDOM(el);
	if (cm === null || !linker.shouldLink(file.path, file.stat.size).link) return null;
	return { view: ctx, cm, file };
}

/** The target menu of the term inside or next to the cursor, or the no-link notice. */
function showTargetsAtCursor({ view, cm, file }: CursorEditor, linker: LinkerFeed, controller: TargetController): void {
	const head = cm.state.selection.main.head;
	const match = autoLinksOnLine(cm.state, head, linker.config.trie, file.path).find((m) => m.from <= head && head <= m.to);
	if (match === undefined) {
		new Notice(NO_LINK_AT_CURSOR);
		return;
	}
	const coords = cm.coordsAtPos(match.from) ?? cm.contentDOM.getBoundingClientRect();
	const host: TargetHost = { workspace: view.app.workspace, sourcePath: file.path, hoverParent: view, restoreFocus: () => cm.focus() };
	controller.showMenuAt(typedTargets(match.targets, linker.config.wordTypeOf), host, { x: coords.left, y: coords.bottom, doc: cm.dom.doc });
}

/**
 * "Show all targets of the link at the cursor" (ADR-6): the target menu at
 * the term on the cursor line, for single and ambiguous terms alike. Hidden
 * outside an editor (Reading view) and where the note gets no automatic links.
 */
export function registerTargetCommand(plugin: Plugin, linker: LinkerFeed, controller: TargetController): void {
	plugin.addCommand({
		id: SHOW_TARGETS_COMMAND_ID,
		name: SHOW_TARGETS_COMMAND_NAME,
		editorCheckCallback: (checking: boolean, _editor: Editor, ctx: MarkdownView | MarkdownFileInfo) => {
			const editor = linkedEditor(ctx, linker);
			if (editor === null) return false;
			if (!checking) showTargetsAtCursor(editor, linker, controller);
			return true;
		},
	});
}

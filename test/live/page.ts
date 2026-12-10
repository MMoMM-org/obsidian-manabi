/**
 * Page-side snippets of the live end-to-end tests (plan T7.3): JavaScript
 * expressions evaluated in the Obsidian window over CDP (`cdp.evaluate`).
 * Each builder returns a self-contained expression; arguments are embedded
 * as JSON literals only, never spliced as code. The DOM parts are
 * unit-tested in jsdom (test/live-unit/page.test.ts) with a fake `app`;
 * jsdom has no layout, so the tests set `globalThis.__mnbLaidOut`.
 *
 * Results are plain JSON so a failing test can print what it found.
 */

/**
 * Embeds a value as a JS literal. `<`, `>`, `/`, U+2028 and U+2029 are
 * escaped as `\uXXXX`: in JSON they only occur inside string literals, where
 * the escape is the same character, and CodeQL accepts this as sanitizing
 * code construction (js/bad-code-sanitization).
 */
export function lit(value: unknown): string {
	return (JSON.stringify(value) ?? "undefined").replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/**
 * Every document Obsidian may render into, as a self-contained expression:
 * the main window, the focused window (`activeDocument`), the settings'
 * window and every popout. A dialog opened from a window lives in that
 * window's document, which `document` alone does not reach. Documents of
 * closed windows are left out.
 */
export const DOCUMENTS = `(() => {
	const docs = [document];
	// A closed window's document keeps its elements: skip it (Chromium also drops its defaultView).
	const add = (d) => { if (d && d.querySelectorAll && !docs.includes(d) && d.defaultView && !d.defaultView.closed) docs.push(d); };
	if (typeof activeDocument !== "undefined") add(activeDocument);
	const s = typeof app !== "undefined" ? app.setting : null;
	if (s && s.containerEl) add(s.containerEl.ownerDocument);
	const floating = typeof app !== "undefined" && app.workspace && app.workspace.floatingSplit ? app.workspace.floatingSplit.children || [] : [];
	for (const w of floating) add(w.doc || (w.win && w.win.document));
	return docs;
})()`;

/**
 * The root element of Obsidian's settings while they are open, else null, as
 * a self-contained expression. Tried in order: the settings object's own
 * elements (in whatever document they live: the main window or a popout),
 * then a `.mod-settings` modal or the vertical tab layout in the main window
 * and every popout window.
 */
export const SETTINGS_ROOT = `(() => {
	const s = typeof app !== "undefined" ? app.setting : null;
	for (const el of [s && s.containerEl, s && s.modalEl, s && s.contentEl]) if (el && el.isConnected && el.querySelector) return el.closest(".modal-container") || el;
	for (const d of ${DOCUMENTS}) {
		const hit = d.querySelector(".modal.mod-settings") || d.querySelector(".vertical-tab-content-container") || d.querySelector(".vertical-tab-content");
		if (hit) return hit.closest(".modal-container, .workspace-leaf, body") || hit;
	}
	return null;
})()`;

/** True while Obsidian's settings are open (see {@link SETTINGS_ROOT}). */
export const SETTINGS_OPEN = `(${SETTINGS_ROOT} !== null)`;

/**
 * True while the settings show Manabi's tab with its rows, as a
 * self-contained expression: rows, and Manabi's own header row
 * (`.mnb-settings-header`) or the active tab named "Manabi". Rows alone
 * are true for every tab.
 */
export const MANABI_TAB_SHOWN = `((root) => {
	if (!root || !root.querySelector(".setting-item")) return false;
	const nav = root.querySelector(".vertical-tab-nav-item.is-active");
	return root.querySelector(".mnb-settings-header") !== null || (!!nav && (nav.textContent || "").trim() === "Manabi");
})(${SETTINGS_ROOT})`;

/** Shared helpers every snippet starts with. */
const PRELUDE = String.raw`
	const __text = (el) => (el ? el.textContent || "" : "").replace(/\s+/g, " ").trim();
	// tag.class1.class2: in this raw prelude \s stays a regex escape (in a plain template literal it would become "s").
	// The class attribute, not className: an SVG element's className is an object.
	const __name = (el) => { const cls = (el.getAttribute("class") || "").trim(); return el.tagName.toLowerCase() + (cls ? "." + cls.split(/\s+/).join(".") : ""); };
	const __label = (el) => { const c = el.cloneNode(true); c.querySelectorAll("kbd").forEach((k) => k.remove()); return __text(c); };
	const __shown = (el) => !!el && el.isConnected && !el.closest("[hidden]") && !el.closest("details:not([open]) > :not(summary)");
	// jsdom lays nothing out: the unit tests replace the layout part through globalThis.__mnbLaidOut.
	const __laidOut = globalThis.__mnbLaidOut || ((el) => el.getClientRects().length > 0);
	const __visible = (el) => __shown(el) && __laidOut(el);
	const __formLeaf = () => {
		const leaves = app.workspace.getLeavesOfType("manabi-form");
		const active = app.workspace.activeLeaf;
		return leaves.find((l) => l === active) || leaves[leaves.length - 1] || null;
	};
	const __formRoot = () => { const leaf = __formLeaf(); return leaf && leaf.view && leaf.view.contentEl ? leaf.view.contentEl : null; };
	const __row = (root, id) => (root ? [...root.querySelectorAll(".mnb-row[data-field]")].find((r) => r.getAttribute("data-field") === id) || null : null);
	const __settingsRoot = () => ${SETTINGS_ROOT};
	const __docs = () => ${DOCUMENTS};
	// The window a capture is aimed at (markWindowSnippet), while it is open; else the main one.
	const __captureDoc = () => { const d = window.__mnbMarked; return d && d.defaultView && !d.defaultView.closed ? d : document; };
	const __popoutDocs = () => (app.workspace && app.workspace.floatingSplit ? app.workspace.floatingSplit.children || [] : []).map((w) => w.doc || (w.win && w.win.document));
	// Elements of another window (settings, popouts) belong to its own realm: use its setters and event classes.
	const __win = (el) => (el.ownerDocument && el.ownerDocument.defaultView) || window;
	const __typeValue = (input, text) => {
		Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set.call(input, text);
		input.dispatchEvent(new (__win(input).Event)("input", { bubbles: true }));
	};
	const __all = (selector) => __docs().flatMap((d) => [...d.querySelectorAll(selector)]);
	// A dialog: a Modal (.modal) or a SuggestModal, which Obsidian 1.15 renders as a bare .prompt.
	const __dialogs = () => __all(".modal-container .modal, .modal-container .prompt");
	const __topModal = () => { const all = __dialogs(); return all[all.length - 1] || null; };
	const __buttons = (scope) => [...scope.querySelectorAll("button, .mod-cta, [role=button]")].filter(__visible);
	const __fieldValue = (row) => {
		const multi = [...row.querySelectorAll(".mnb-rows input")];
		if (multi.length > 0) return multi.map((i) => i.value);
		const checked = row.querySelector("[role=radio][aria-checked=true]");
		if (checked) return checked.getAttribute("data-value");
		const box = row.querySelector("input[type=checkbox]");
		if (box) return box.checked;
		const input = row.querySelector("input, textarea, select");
		if (input) return input.value;
		const ro = row.querySelector(".mnb-readonly");
		return ro ? __text(ro) : null;
	};
`;

function sync(body: string): string {
	return `(() => {${PRELUDE}\n${body}\n})()`;
}

function async(body: string): string {
	return `(async () => {${PRELUDE}\n${body}\n})()`;
}

// ── Modals, notices, buttons ──────────────────────────────────────────

export interface ModalState {
	/** "modal" for a Modal, "prompt" for a SuggestModal (no title, no close button in Obsidian 1.15). */
	kind: "modal" | "prompt";
	/** `.modal-title`; empty for a prompt. */
	title: string;
	/** The prompt input's placeholder; empty for a modal. */
	placeholder: string;
	text: string;
	buttons: string[];
}

/** Every open modal and prompt, bottom to top: kind, title, placeholder, text, visible button labels. */
export function modalsSnippet(): string {
	return sync(`return __dialogs().map((m) => {
		const prompt = m.classList.contains("prompt");
		const input = prompt ? m.querySelector("input") : null;
		return {
			kind: prompt ? "prompt" : "modal",
			title: __text(m.querySelector(".modal-title")),
			placeholder: input ? input.getAttribute("placeholder") || "" : "",
			text: __text(prompt ? m.querySelector(".prompt-results") : m.querySelector(".modal-content") || m),
			buttons: __buttons(m).map(__label),
		};
	});`);
}

/** Every `.modal-container` still in any document, bottom to top, described for an error message. */
export function openContainersSnippet(): string {
	return sync(`return __all(".modal-container").map((c) => {
		const m = c.querySelector(".modal, .prompt");
		const prompt = !!m && m.classList.contains("prompt");
		const input = prompt ? m.querySelector("input") : null;
		const name = __text(m && m.querySelector(".modal-title")) || (input && input.getAttribute("placeholder")) || "";
		const what = !m ? "container" : prompt ? "prompt" : "modal";
		return what + (name ? " " + JSON.stringify(name) : "") + " (" + String(c.className) + ")" + (c.ownerDocument === document ? "" : " in another window");
	});`);
}

export interface EscapeTarget {
	/** False when nothing is open. */
	found: boolean;
	/** True when the top dialog is in the main window, where a CDP key press reaches it. */
	main: boolean;
	/** What got the focus: "input", "prompt", "modal" or "container". */
	focused: string;
}

/**
 * Focuses the top dialog's input (a prompt) or the dialog itself, so an
 * Escape goes to it. A dialog in another window, which the main window's CDP
 * key press does not reach, gets a keydown Escape dispatched in its own realm.
 */
export function focusTopDialogSnippet(): string {
	return sync(`const all = __all(".modal-container");
	const c = all[all.length - 1];
	if (!c) return { found: false, main: true, focused: "" };
	const m = c.querySelector(".modal, .prompt");
	const input = m ? m.querySelector("input") : null;
	const target = input || m || c;
	if (!input && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
	target.focus();
	const main = c.ownerDocument === document;
	if (!main) target.dispatchEvent(new (__win(target).KeyboardEvent)("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
	return { found: true, main, focused: input ? "input" : !m ? "container" : m.classList.contains("prompt") ? "prompt" : "modal" };`);
}

/** Clicks the backdrop (`.modal-bg`) of every open container, top first; returns how many it clicked. */
export function clickBackdropsSnippet(): string {
	return sync(`const bgs = __all(".modal-container .modal-bg").reverse();
	bgs.forEach((bg) => bg.click());
	return bgs.length;`);
}

// ── Themes and the window to capture ──────────────────────────────────

/** Attribute on the `<html>` of the window a screenshot or close is aimed at; matched in each CDP page target. */
export const CAPTURE_MARK = "data-mnb-capture";

/** Switches to Obsidian's default light (moonstone) or dark (obsidian) theme in every window; returns the API that did it. */
export function applyThemeSnippet(theme: "light" | "dark"): string {
	const dark = theme === "dark";
	return sync(`const name = ${lit(dark ? "obsidian" : "moonstone")};
	let via = "body classes";
	if (typeof app.changeTheme === "function") { app.changeTheme(name); via = "app.changeTheme"; }
	else if (typeof app.setTheme === "function") { app.setTheme(name); via = "app.setTheme"; }
	for (const d of __docs()) { d.body.classList.toggle("theme-dark", ${lit(dark)}); d.body.classList.toggle("theme-light", ${lit(!dark)}); }
	return via;`);
}

/**
 * The theme the marked window (else the main one) shows: its body classes
 * and the computed background of the first opaque of `.workspace`, the
 * settings dialog and body (see ThemeProbe in theme.ts).
 */
export function themeProbeSnippet(): string {
	return sync(`const doc = __captureDoc();
	const view = doc.defaultView || window;
	let background = "";
	for (const el of [doc.querySelector(".workspace"), doc.querySelector(".modal.mod-settings"), doc.body]) {
		if (!el) continue;
		let c = "";
		try { c = view.getComputedStyle(el).backgroundColor || ""; } catch (e) { c = ""; }
		if (c !== "" && c !== "transparent" && !/^rgba\\(.*,\\s*0\\s*\\)$/.test(c)) { background = c; break; }
	}
	return { dark: doc.body.classList.contains("theme-dark"), light: doc.body.classList.contains("theme-light"), background };`);
}

export interface MarkResult {
	/** "other" when the window is not the main one (Obsidian 1.15 desktop settings); "none" when there are no settings to mark. */
	where: "main" | "other" | "none";
	title: string;
}

/**
 * Marks the window to aim at with `token` (on its `<html>`) and remembers
 * its document: for "settings" the settings' window; for "capture" the
 * settings' window when it is not the main one, else the window of the top
 * dialog, else the main window.
 */
export function markWindowSnippet(token: string, scope: "capture" | "settings"): string {
	return sync(`const settings = __settingsRoot();
	const settingsDoc = settings ? settings.ownerDocument : null;
	let doc = null;
	if (${lit(scope)} === "settings") doc = settingsDoc;
	else if (settingsDoc && settingsDoc !== document) doc = settingsDoc;
	else { const all = __all(".modal-container"); const top = all[all.length - 1]; doc = top ? top.ownerDocument : document; }
	for (const d of __docs()) d.documentElement.removeAttribute(${lit(CAPTURE_MARK)});
	window.__mnbMarked = doc;
	if (!doc) return { where: "none", title: "" };
	doc.documentElement.setAttribute(${lit(CAPTURE_MARK)}, ${lit(token)});
	return { where: doc === document ? "main" : "other", title: String(doc.title || "") };`);
}

/**
 * What the marked window shows of the settings: "closed" (no window),
 * "hidden" (its document is hidden: a window Obsidian keeps to reuse),
 * "empty" (open, but the settings are no longer in it) or "open" (the
 * settings still in it). Only "open" means the settings are still shown.
 */
export type MarkedSettingsWindow = "closed" | "hidden" | "empty" | "open";

/** The {@link MarkedSettingsWindow} state of the marked window. */
export function markedSettingsWindowSnippet(): string {
	return sync(`const d = window.__mnbMarked;
	if (!d || !d.defaultView || d.defaultView.closed) return "closed";
	if (d.visibilityState === "hidden") return "hidden";
	const root = __settingsRoot();
	return root && root.ownerDocument === d ? "open" : "empty";`);
}

/** Removes the window mark and the scroller numbers, and forgets the marked document. */
export function unmarkWindowSnippet(): string {
	return sync(`const d = window.__mnbMarked;
	if (d && d.documentElement) d.documentElement.removeAttribute(${lit(CAPTURE_MARK)});
	for (const doc of [d, document]) if (doc && doc.querySelectorAll) doc.querySelectorAll("[" + ${lit(SCROLLER_MARK)} + "]").forEach((el) => el.removeAttribute(${lit(SCROLLER_MARK)}));
	window.__mnbMarked = null;
	return true;`);
}

// ── Regions and the clean state (spec 004) ─────────────────────────────

/** A settings section: from the heading `heading` to the next one of its level, or on to the end of the section of the later heading `through`. */
export interface HeadingSpan {
	heading: string;
	through?: string;
}

/** The active editor's lines from the line whose text is `from` (and `before` lines above it) to the note's last non-empty line. */
export interface EditorLines {
	editorLines: { from: string; before: number };
}

/** Padding around an editor line span, so the text does not touch the picture's edge (CSS px). */
export const EDITOR_LINES_PAD = 12;

/**
 * The rectangle of a region in the captured window (`window.__mnbMarked`,
 * else the main one), in page CSS pixels rounded outward, or null when it
 * is absent or has no size. A selector: its first visible match. A
 * `{ heading }`: the settings section under the `.setting-item-heading`
 * of that name, up to the next heading of the same level or above (the
 * level is the number of enclosing `.setting-group`s) that leads its group
 * (or stands outside one); a heading inside a group that starts with other
 * rows (a headingless group) belongs to the section, so such a group
 * counts whole, as does a group the heading heads, so its frame shows.
 * `through` moves the end to the one after that later heading. An
 * `{ editorLines }`: measured with the active editor's CodeMirror view
 * (`editor.cm`), padded by {@link EDITOR_LINES_PAD}.
 */
export function regionRectSnippet(region: string | HeadingSpan | EditorLines): string {
	return sync(`const doc = __captureDoc();
	const view = doc.defaultView || window;
	const region = ${lit(region)};
	let parts = [];
	let pad = 0;
	if (typeof region === "string") {
		const el = [...doc.querySelectorAll(region)].filter(__visible)[0];
		if (el) parts = [el];
	} else if (region.editorLines) {
		const leaf = app.workspace.activeLeaf;
		const cm = leaf && leaf.view && leaf.view.editor && leaf.view.editor.cm;
		const lines = cm ? cm.state.doc : null;
		let at = 0;
		if (lines) for (let n = 1; n <= lines.lines && at === 0; n++) if (lines.line(n).text.trim() === region.editorLines.from) at = n;
		if (at > 0) {
			let last = lines.lines;
			while (last > at && lines.line(last).text.trim() === "") last--;
			const first = Math.max(1, at - region.editorLines.before);
			const top = cm.lineBlockAt(lines.line(first).from).top + cm.documentTop;
			const bottom = cm.lineBlockAt(lines.line(last).from).bottom + cm.documentTop;
			const column = cm.contentDOM.getBoundingClientRect();
			parts = [{ getBoundingClientRect: () => ({ left: column.left, right: column.right, top, bottom, width: column.right - column.left, height: bottom - top }) }];
			pad = ${EDITOR_LINES_PAD};
		}
	} else {
		const HEADING = ".setting-item-heading";
		const heads = [...doc.querySelectorAll(HEADING)];
		const nameOf = (h) => __text(h.querySelector(".setting-item-name") || h);
		const head = heads.find((h) => nameOf(h) === region.heading);
		const from = head && region.through !== undefined ? heads.slice(heads.indexOf(head) + 1).find((h) => nameOf(h) === region.through) : head;
		if (head && from) {
			const level = (el) => { let n = 0; for (let g = el.parentElement && el.parentElement.closest(".setting-group"); g; g = g.parentElement && g.parentElement.closest(".setting-group")) n++; return n; };
			const leads = (h) => { const g = h.parentElement && h.parentElement.closest(".setting-group"); return !g || g.contains(head) || g.querySelector(".setting-item") === h; };
			const end = heads.slice(heads.indexOf(from) + 1).find((h) => level(h) <= level(head) && leads(h)) || null;
			const within = (el) => (head.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) && !head.contains(el) && (!end || (!el.contains(end) && (el.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING)));
			parts = [head, ...[...doc.querySelectorAll(".setting-item, .setting-group")].filter(within)];
			const group = head.closest(".setting-group");
			if (group && group.querySelector(HEADING) === head && (!end || !group.contains(end))) parts.push(group);
		}
	}
	const boxes = parts.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
	if (boxes.length === 0) return null;
	const left = Math.floor(Math.min(...boxes.map((r) => r.left)) - pad + (view.scrollX || 0));
	const top = Math.floor(Math.min(...boxes.map((r) => r.top)) - pad + (view.scrollY || 0));
	const right = Math.ceil(Math.max(...boxes.map((r) => r.right)) + pad + (view.scrollX || 0));
	const bottom = Math.ceil(Math.max(...boxes.map((r) => r.bottom)) + pad + (view.scrollY || 0));
	return { x: left, y: top, width: right - left, height: bottom - top };`);
}

/** Attribute of the style element the clean state adds. */
export const CLEAN_STATE_MARK = "data-mnb-clean-state";

/**
 * What the clean state hides: the caret (native and CodeMirror's), tooltips,
 * hover popovers, notices, and Spaced Repetition's due count in the status bar
 * (it changes from day to day; spec 004 risk "Screenshots differ run to run").
 */
const CLEAN_STATE_CSS = `*, *::before, *::after { caret-color: transparent !important; }
.cm-cursorLayer, .cm-dropCursor { visibility: hidden !important; }
.tooltip, .popover.hover-popover, .notice-container, .notice { display: none !important; }
.status-bar-item.plugin-obsidian-spaced-repetition { display: none !important; }`;

/** Added for clipped shots: Obsidian's floating status bar lies over the bottom right of a note view or the side panel. */
const HIDE_STATUS_BAR_CSS = `.status-bar { display: none !important; }`;

/**
 * The clean state of the captured window before a shot (ADR-7): one style
 * (see CLEAN_STATE_CSS; with `hideStatusBar` also the status bar), the
 * active element blurred. A second call sets the style's text anew.
 */
export function cleanStateSnippet(options: { hideStatusBar?: boolean } = {}): string {
	const css = options.hideStatusBar === true ? `${CLEAN_STATE_CSS}\n${HIDE_STATUS_BAR_CSS}` : CLEAN_STATE_CSS;
	return sync(`const doc = __captureDoc();
	let style = doc.querySelector("style[" + ${lit(CLEAN_STATE_MARK)} + "]");
	if (!style) {
		style = doc.createElement("style");
		style.setAttribute(${lit(CLEAN_STATE_MARK)}, "");
		(doc.head || doc.documentElement).append(style);
	}
	style.textContent = ${lit(css)};
	const active = doc.activeElement;
	if (active && active !== doc.body && typeof active.blur === "function") active.blur();
	return true;`);
}

/** Removes the clean state's style from the captured window. */
export function undoCleanStateSnippet(): string {
	return sync(`__captureDoc().querySelectorAll("style[" + ${lit(CLEAN_STATE_MARK)} + "]").forEach((el) => el.remove());
	return true;`);
}

/** The scrollers whose content a capture should show in full: note views, forms and panels (their view content), dialogs, the settings list. */
export const SCROLLERS = [".view-content", ".markdown-preview-view", ".cm-scroller", ".modal", ".modal-content", ".prompt-results", ".vertical-tab-content", ".vertical-tab-content-container"] as const;

/** Layout boxes that are not content even with a background (CodeMirror's structure and gutters, the Reading view sizer). */
export const STRUCTURE = [".cm-gutters", ".cm-gutter", ".cm-sizer", ".cm-contentContainer", ".cm-content", ".cm-layer", ".markdown-preview-sizer", ".markdown-preview-pusher", ".workspace-leaf-content", ".view-content"] as const;

/** Attribute that numbers the measured scrollers, so a tile can scroll the one it was measured on. */
export const SCROLLER_MARK = "data-mnb-scroller";

export interface MeasuredScroller {
	/** tag.classes, for the log. */
	el: string;
	/** Its number in {@link SCROLLER_MARK}. */
	index: number;
	/** Bottom of its last laid-out text or media, from the top of its scrolled content (CSS px); scroll-past-end padding is not content. */
	content: number;
	/** Its visible height (clientHeight). */
	client: number;
	/** True when it really scrolls (overflow-y auto/scroll/overlay and more to scroll). */
	scrollable: boolean;
	/** True when it clips its content (overflow-y not visible); content past a non-clipping box still shows. */
	clips: boolean;
	/** Index of the nearest measured scroller around it, or null. */
	parent: number | null;
}

export interface ScrollOverflow {
	/** The capture window's viewport height (CSS px). */
	viewport: number;
	/** Every visible scroller of the capture window. */
	scrollers: MeasuredScroller[];
}

/**
 * Measures the visible scrollers of the capture window: how far down their
 * real content goes, their visible height, whether they scroll and the
 * nearest measured scroller around each. Content is what has its own text,
 * media, form controls, progress/meter/details, and boxes with a background
 * or border; empty layout boxes (Obsidian's scroll-past-end padding,
 * CodeMirror's structure) do not count, nor content that is hidden,
 * transparent or beside the scroller's box (a page slid out sideways: on
 * Obsidian 1.15 desktop the main settings list stays laid out next to a
 * sub-page such as Templates); content inside an inner clipping box (a
 * scrolling diff pane) counts only down to that box. For CodeMirror and
 * Reading view the
 * sizer's height without its bottom padding also counts, so lines not
 * rendered yet (virtualised) are included. Numbers the scrollers with
 * {@link SCROLLER_MARK} after measuring.
 */
export function scrollOverflowSnippet(): string {
	return sync(`const doc = __captureDoc();
	const view = doc.defaultView || window;
	const MEDIA = ["IMG", "SVG", "CANVAS", "VIDEO", "INPUT", "TEXTAREA", "SELECT", "BUTTON", "HR", "IFRAME", "PROGRESS", "METER", "DETAILS"];
	const STRUCTURE = ${lit(STRUCTURE.join(", "))};
	const style = (el) => { try { return view.getComputedStyle(el); } catch (e) { return null; } };
	const px = (v) => parseFloat(v) || 0;
	const padBottom = (el) => { const cs = el ? style(el) : null; return cs ? px(cs.paddingBottom) : 0; };
	const transparent = (c) => !c || c === "transparent" || /^rgba\\(.*,\\s*0\\s*\\)$/.test(c);
	const boxed = (d) => { if (d.matches(STRUCTURE)) return false; const cs = style(d); return !!cs && (!transparent(cs.backgroundColor) || ["Top", "Right", "Bottom", "Left"].some((s) => px(cs["border" + s + "Width"]) > 0 && cs["border" + s + "Style"] !== "none")); };
	const ownText = (d) => [...d.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== "");
	const isContent = (d, el) => MEDIA.includes(d.tagName.toUpperCase()) || ownText(d) || (d !== el && boxed(d));
	// Shown: not hidden or transparent (itself or an ancestor). checkVisibility where the browser has it.
	const shown = (d) => {
		if (typeof d.checkVisibility === "function") return d.checkVisibility({ visibilityProperty: true, opacityProperty: true });
		for (let a = d; a; a = a.parentElement) { const cs = style(a); if (cs && (cs.visibility === "hidden" || cs.opacity === "0")) return false; }
		return true;
	};
	const overflowY = (a) => { const cs = style(a); return cs ? cs.overflowY || cs.overflow || "visible" : "visible"; };
	const clipping = (a) => overflowY(a) !== "visible";
	// The bottom of d as it shows inside el: cut at every clipping box between them (an inner scrolling pane such as a diff).
	const clippedBottom = (d, el, r, clips) => {
		let bottom = r.bottom;
		for (let a = d.parentElement; a && a !== el; a = a.parentElement) {
			if (!clips.has(a)) clips.set(a, clipping(a) ? a.getBoundingClientRect() : null);
			const box = clips.get(a);
			if (box) bottom = Math.min(bottom, box.bottom);
		}
		return bottom;
	};
	const walk = (el, origin) => {
		const box = el.getBoundingClientRect();
		const clips = new Map();
		let bottom = 0;
		for (const d of [el, ...el.querySelectorAll("*")]) {
			const r = d.getBoundingClientRect();
			if (r.height <= 0 || !isContent(d, el)) continue;
			// Beside the scroller's box (a page slid out sideways, e.g. the main settings list behind a sub-page) is not shown.
			if (r.right <= box.left || r.left >= box.right) continue;
			if (!shown(d)) continue;
			bottom = Math.max(bottom, clippedBottom(d, el, r, clips) - origin);
		}
		return bottom;
	};
	// Virtualised content: the sizer's extent without the padding below it (scroll past end).
	const sized = (el, origin) => {
		if (el.matches(".cm-scroller")) return el.scrollHeight - padBottom(el) - [".cm-sizer", ".cm-contentContainer", ".cm-content"].reduce((sum, s) => sum + padBottom(el.querySelector(s)), 0);
		const sizer = el.matches(".markdown-preview-view") ? el.querySelector(".markdown-preview-sizer") : null;
		return sizer ? sizer.getBoundingClientRect().bottom - origin - padBottom(sizer) : 0;
	};
	const contentOf = (el) => { const origin = el.getBoundingClientRect().top + (el.clientTop || 0) - el.scrollTop; return Math.ceil(Math.max(walk(el, origin), sized(el, origin))); };
	const scrolls = (el) => ["auto", "scroll", "overlay"].includes(overflowY(el)) && el.scrollHeight - el.clientHeight > 1;
	const els = [...doc.querySelectorAll(${lit(SCROLLERS.join(", "))})].filter(__visible);
	const scrollers = els.map((el, index) => {
		let parent = null;
		for (let p = el.parentElement; p && parent === null; p = p.parentElement) { const i = els.indexOf(p); if (i >= 0) parent = i; }
		return { el: __name(el), index, content: contentOf(el), client: el.clientHeight, scrollable: scrolls(el), clips: clipping(el), parent };
	});
	doc.querySelectorAll("[" + ${lit(SCROLLER_MARK)} + "]").forEach((el) => el.removeAttribute(${lit(SCROLLER_MARK)}));
	els.forEach((el, index) => el.setAttribute(${lit(SCROLLER_MARK)}, String(index)));
	return { viewport: view.innerHeight, scrollers };`);
}

/** Scrolls measured scroller `index` of the capture window to `top`; returns where it got to, or null when it is gone. */
export function scrollScrollerSnippet(index: number, top: number): string {
	return sync(`const el = __captureDoc().querySelector("[" + ${lit(SCROLLER_MARK)} + "=" + JSON.stringify(${lit(String(index))}) + "]");
	if (!el) return null;
	el.scrollTop = ${lit(top)};
	return el.scrollTop;`);
}

/** Running animations of the capture window that will end (a sub-page sliding in); endless ones such as a blinking cursor do not count. */
export function runningAnimationsSnippet(): string {
	return sync(`const doc = __captureDoc();
	if (typeof doc.getAnimations !== "function") return 0;
	return doc.getAnimations().filter((a) => a.playState === "running" && (!a.effect || !a.effect.getComputedTiming || Number.isFinite(a.effect.getComputedTiming().iterations))).length;`);
}

/** Resolves after two animation frames of the capture window (a painted frame after a change); false when frames do not come within 1 s. */
export function twoFramesSnippet(): string {
	return async(`const view = __captureDoc().defaultView || window;
	return await new Promise((resolve) => {
		const timer = setTimeout(() => resolve(false), 1000);
		view.requestAnimationFrame(() => view.requestAnimationFrame(() => { clearTimeout(timer); resolve(true); }));
	});`);
}

/** Texts of the notices on screen. */
export function noticesSnippet(): string {
	return sync(`return __all(".notice").map(__text);`);
}

export interface ClickResult {
	clicked: boolean;
	/** The visible button labels in scope, for the failure message. */
	labels: string[];
}

export type Scope = "modal" | "form" | { selector: string };

function scopeExpr(scope: Scope): string {
	if (scope === "modal") return "__topModal()";
	if (scope === "form") return "__formRoot()";
	return `(() => { const all = __all(${lit(scope.selector)}).filter(__visible); return all[all.length - 1] || null; })()`;
}

/** Clicks the visible button whose label (without its shortcut hint) is `label`, in the top modal, the active form or a selector. */
export function clickButtonSnippet(scope: Scope, label: string): string {
	return sync(`const root = ${scopeExpr(scope)};
	if (!root) return { clicked: false, labels: [] };
	const buttons = __buttons(root);
	const hit = buttons.find((b) => __label(b) === ${lit(label)});
	if (hit) hit.click();
	return { clicked: !!hit, labels: buttons.map(__label) };`);
}

// ── Forms ─────────────────────────────────────────────────────────────

export interface FormField {
	value: unknown;
	visible: boolean;
	label: string;
	/** Error and note texts under the field. */
	messages: string[];
	badges: string[];
}

export interface FormState {
	open: boolean;
	heading: string;
	fields: Record<string, FormField>;
	/** Labels of the kanji companion toggles, with their state. */
	kanji: Array<{ label: string; checked: boolean }>;
	banners: Array<{ text: string; buttons: string[] }>;
	actions: string[];
	submitDisabled: boolean | null;
	/** `data-field` of the focused element's row, or its tag name. */
	focused: string | null;
	/** Where the note will be saved ("Saved as …"). */
	saved: string;
	moreOpen: boolean | null;
}

/** The active (else the newest) Manabi form: fields, banners, buttons, focus. */
export function formStateSnippet(): string {
	return sync(`const root = __formRoot();
	if (!root) return { open: false, heading: "", fields: {}, kanji: [], banners: [], actions: [], submitDisabled: null, focused: null, saved: "", moreOpen: null };
	const fields = {};
	for (const row of root.querySelectorAll(".mnb-row[data-field]")) {
		const id = row.getAttribute("data-field");
		if (id === "kanji-notes" || id === "update-card") continue;
		fields[id] = {
			value: __fieldValue(row),
			visible: __visible(row),
			label: __text(row.querySelector(".mnb-label")),
			messages: [...row.querySelectorAll(".mnb-error, .mnb-note, .mnb-hint")].map(__text).filter(Boolean),
			badges: [...row.querySelectorAll(".mnb-badge")].map(__text),
		};
	}
	const kanji = [...root.querySelectorAll(".mnb-kanji-list label")].filter(__visible).map((l) => ({ label: __text(l), checked: !!(l.querySelector("input") || {}).checked }));
	const banners = [...root.querySelectorAll(".mnb-banner")].filter(__visible).map((b) => ({ text: __text(b.querySelector("p") || b), buttons: __buttons(b).map(__label) }));
	const bar = root.querySelector(".mnb-form-actions");
	const submit = bar ? bar.querySelector(".mod-cta") : null;
	const active = document.activeElement;
	const focusedRow = active && root.contains(active) ? active.closest("[data-field]") : null;
	const more = root.querySelector("details.mnb-more");
	return {
		open: true,
		heading: __text(root.querySelector(".mnb-form h1")),
		fields,
		kanji,
		banners,
		actions: bar ? __buttons(bar).map(__label) : [],
		submitDisabled: submit ? submit.disabled : null,
		focused: focusedRow ? focusedRow.getAttribute("data-field") : active && root.contains(active) ? active.tagName.toLowerCase() : null,
		saved: __text(root.querySelector(".mnb-saved")),
		moreOpen: more ? more.open : null,
	};`);
}

export interface SetFieldResult {
	ok: boolean;
	/** What was changed: text, segmented, checkbox, select; or why not. */
	how: string;
}

/**
 * Sets a form field like a user would: types into a text input (input
 * event), presses a segmented button, ticks a checkbox or picks a select
 * option. `index` picks one input of a multi-row field.
 */
export function setFieldSnippet(fieldId: string, value: string | boolean, index = 0): string {
	return sync(`const root = __formRoot();
	const row = __row(root, ${lit(fieldId)});
	if (!row) return { ok: false, how: "no field " + ${lit(fieldId)} + (root ? "; fields: " + [...root.querySelectorAll(".mnb-row[data-field]")].map((r) => r.getAttribute("data-field")).join(", ") : "; no form open") };
	const value = ${lit(value)};
	const radio = [...row.querySelectorAll("[role=radio]")];
	if (radio.length > 0) {
		const hit = radio.find((b) => b.getAttribute("data-value") === value || __label(b) === value);
		if (!hit) return { ok: false, how: "no option " + value + "; options: " + radio.map((b) => b.getAttribute("data-value")).join(", ") };
		hit.click();
		return { ok: true, how: "segmented" };
	}
	const box = row.querySelector("input[type=checkbox]");
	if (box && typeof value === "boolean") {
		if (box.checked !== value) box.click();
		return { ok: true, how: "checkbox" };
	}
	const select = row.querySelector("select");
	if (select) {
		select.value = String(value);
		select.dispatchEvent(new (__win(select).Event)("change", { bubbles: true }));
		return { ok: true, how: "select" };
	}
	const inputs = [...row.querySelectorAll("input:not([type=checkbox]), textarea")];
	const input = inputs[${lit(index)}];
	if (!input) return { ok: false, how: "no text input " + ${lit(index)} + " in " + ${lit(fieldId)} };
	input.focus();
	__typeValue(input, String(value));
	return { ok: true, how: "text" };`);
}

/** Ticks or clears a toggle of the active form found by its label text (kanji companions). */
export function setLabeledCheckSnippet(label: string, checked: boolean): string {
	return sync(`const root = __formRoot();
	const labels = root ? [...root.querySelectorAll("label.mnb-check")] : [];
	const hit = labels.find((l) => __text(l) === ${lit(label)});
	if (!hit) return { ok: false, how: "no toggle " + ${lit(label)} + "; toggles: " + labels.map(__text).join(" | ") };
	const box = hit.querySelector("input[type=checkbox]") || document.getElementById(hit.getAttribute("for"));
	if (box.checked !== ${lit(checked)}) box.click();
	return { ok: true, how: "checkbox" };`);
}

/** Focuses the first text input of a form field; true when it has focus. */
export function focusFieldSnippet(fieldId: string): string {
	return sync(`const root = __formRoot();
	const row = __row(root, ${lit(fieldId)});
	const input = row ? row.querySelector("input:not([type=checkbox]), textarea") : null;
	if (!input) return false;
	input.focus();
	return document.activeElement === input;`);
}

// ── Layout ────────────────────────────────────────────────────────────

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Bounding boxes of the visible elements matching `selector` inside the active form (mobile layout checks). */
export function formBoxesSnippet(selector: string): string {
	return sync(`const root = __formRoot();
	if (!root) return [];
	return [...root.querySelectorAll(${lit(selector)})].filter(__visible).map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });`);
}

/**
 * Obsidian's mobile bottom navigation bar (back, forward, search, new tab,
 * tabs, menu): `.mobile-navbar`, created on mobile only (phone; hidden on
 * tablets). While floating navigation is on (`body.is-floating-nav`, the
 * default) it is fixed over the bottom of the views, above the safe-area
 * inset; otherwise it sits below them. Either way no form button may be
 * under it.
 */
export const FLOATING_NAV = ".mobile-navbar";

export interface NavOverlap {
	/** The bar's box, or null when there is none. */
	nav: Box | null;
	/** The form's buttons matching the selector that the bar covers (any overlap). */
	overlapping: Array<{ label: string; box: Box }>;
}

/** Which of the active form's buttons (`selector`) the floating navigation bar covers. */
export function floatingNavOverlapSnippet(selector = ".mnb-form-actions button"): string {
	return sync(`const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
	const nav = [...document.querySelectorAll(${lit(FLOATING_NAV)})].filter(__visible)[0];
	if (!nav) return { nav: null, overlapping: [] };
	const n = box(nav);
	const root = __formRoot();
	const buttons = root ? [...root.querySelectorAll(${lit(selector)})].filter(__visible) : [];
	const overlaps = (b) => b.x < n.x + n.width && n.x < b.x + b.width && b.y < n.y + n.height && n.y < b.y + b.height;
	return { nav: n, overlapping: buttons.map((el) => ({ label: __label(el), box: box(el) })).filter((o) => overlaps(o.box)) };`);
}

/** The centre of the `index`-th visible match of `selector` in the window, scrolled into view; null when none. */
export function centerOfSnippet(selector: string, index = 0): string {
	return sync(`const el = [...document.querySelectorAll(${lit(selector)})].filter(__visible)[${lit(index)}];
	if (!el) return null;
	el.scrollIntoView({ block: "center" });
	const r = el.getBoundingClientRect();
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`);
}

// ── Automatic links ───────────────────────────────────────────────────

export interface AutoLinkSeen {
	text: string;
	href: string;
	/** First word of the line or block holding the link (the fixture's ASCII marker). */
	marker: string;
	/** The closest excluded ancestor (code, link, math, tag, embed, properties), or "". */
	inside: string;
}

/** Ancestors an automatic link must never sit in (AC-10.3). */
export const EXCLUDED_ANCESTORS = "code, pre, .math, mjx-container, .tag, .internal-embed, .metadata-container, .frontmatter, .cm-hmd-codeblock, .HyperMD-codeblock";

/**
 * Every automatic link (`a.mnb-auto-link`) under the matches of `rootSelector`
 * in the window, with the marker of its line or block and any excluded ancestor.
 */
export function autoLinksSnippet(rootSelector: string): string {
	return sync(`const roots = [...document.querySelectorAll(${lit(rootSelector)})].filter(__visible);
	const out = [];
	for (const root of roots) for (const a of root.querySelectorAll("a.mnb-auto-link")) {
		const block = a.closest(".cm-line, p, li, pre, td, th, h1, h2, h3, h4, h5, h6, blockquote, .math-block, .metadata-container");
		const excluded = a.parentElement ? a.parentElement.closest(${lit(EXCLUDED_ANCESTORS)} + ", a") : null;
		out.push({
			text: __text(a),
			href: a.getAttribute("data-href") || "",
			marker: block ? (__text(block).split(" ")[0] || "") : "",
			inside: excluded ? __name(excluded) : "",
		});
	}
	return out;`);
}

/** Text of each `.cm-line` of the active editor (for failure messages). */
export function editorLinesSnippet(): string {
	return sync(`const view = app.workspace.activeLeaf && app.workspace.activeLeaf.view;
	const root = view && view.containerEl;
	return root ? [...root.querySelectorAll(".cm-content .cm-line")].map(__text) : [];`);
}

// ── Workspace probes ──────────────────────────────────────────────────

/**
 * Wraps `app.workspace.trigger` and `openLinkText` once to count hover-link
 * events by source and link opens (native vs Manabi's fallback handlers).
 * Read and reset the counts with {@link linkEventsSnippet}.
 */
export function installLinkProbeSnippet(): string {
	return sync(`const ws = app.workspace;
	if (!ws.__mnbProbe) {
		const probe = { hover: {}, opens: [] };
		const trigger = ws.trigger;
		ws.trigger = function (name, ...args) {
			if (name === "hover-link") { const src = (args[0] && args[0].source) || "?"; probe.hover[src] = (probe.hover[src] || 0) + 1; }
			return trigger.call(this, name, ...args);
		};
		const open = ws.openLinkText;
		ws.openLinkText = function (linktext, sourcePath, ...rest) {
			probe.opens.push({ linktext, stack: (new Error().stack || "").split("\\n").slice(2, 6).map((s) => s.trim()).join(" < ") });
			return open.call(this, linktext, sourcePath, ...rest);
		};
		ws.__mnbProbe = probe;
	}
	return true;`);
}

export interface LinkEvents {
	/** hover-link triggers by source ("manabi" = Manabi's fallback handler; "editor"/"preview" = Obsidian's own). */
	hover: Record<string, number>;
	opens: Array<{ linktext: string; stack: string }>;
}

/** The probe's counts since the last read; resets them. */
export function linkEventsSnippet(): string {
	return sync(`const probe = app.workspace.__mnbProbe;
	if (!probe) return { hover: {}, opens: [] };
	const out = { hover: { ...probe.hover }, opens: [...probe.opens] };
	probe.hover = {};
	probe.opens = [];
	return out;`);
}

// ── Ambiguous automatic links (spec 005, #46) ─────────────────────────

export interface AmbiguousLinkSeen {
	text: string;
	/** `data-href`: the primary target's link text. */
	href: string;
	/** `aria-label`: "<text>, <n> targets". */
	label: string;
	role: string;
	tabindex: string;
	/** An `href` would let Obsidian preview and open the word itself. */
	hasHref: boolean;
	/** `internal-link` would do the same through Obsidian's delegation. */
	internal: boolean;
	/** Text of the `[1|2…]` numbers after the word, null when off. */
	numbers: string | null;
	/** `data-href` of each number's native link. */
	numberHrefs: string[];
}

/** Every ambiguous automatic link (`a.mnb-auto-link.mnb-ambiguous`) under the visible matches of `rootSelector`. */
export function ambiguousLinksSnippet(rootSelector: string): string {
	return sync(`const roots = [...document.querySelectorAll(${lit(rootSelector)})].filter(__visible);
	const out = [];
	for (const root of roots) for (const a of root.querySelectorAll("a.mnb-auto-link.mnb-ambiguous")) {
		const next = a.nextElementSibling;
		const numbers = next && next.classList.contains("mnb-target-numbers") ? next : null;
		out.push({
			text: __text(a),
			href: a.getAttribute("data-href") || "",
			label: a.getAttribute("aria-label") || "",
			role: a.getAttribute("role") || "",
			tabindex: a.getAttribute("tabindex") || "",
			hasHref: a.hasAttribute("href"),
			internal: a.classList.contains("internal-link"),
			numbers: numbers ? __text(numbers) : null,
			numberHrefs: numbers ? [...numbers.querySelectorAll("a")].map((n) => n.getAttribute("data-href") || "") : [],
		});
	}
	return out;`);
}

export interface LinkStyle {
	borderBottomStyle: string;
	borderBottomWidth: string;
	textDecorationLine: string;
	color: string;
	borderBottomColor: string;
	/** `var(--link-color)` as computed in the link's place, to compare with `color`. */
	linkColor: string;
}

/** Computed underline and colour of the first visible match of `selector`, null when none. */
export function linkStyleSnippet(selector: string): string {
	return sync(`const el = [...document.querySelectorAll(${lit(selector)})].filter(__visible)[0];
	if (!el) return null;
	const cs = __win(el).getComputedStyle(el);
	const probe = el.ownerDocument.createElement("span");
	probe.setAttribute("data-mnb-color-probe", "");
	probe.style.color = "var(--link-color)";
	(el.parentElement || el.ownerDocument.body).appendChild(probe);
	const linkColor = __win(el).getComputedStyle(probe).color;
	probe.remove();
	return { borderBottomStyle: cs.borderBottomStyle, borderBottomWidth: cs.borderBottomWidth, textDecorationLine: cs.textDecorationLine, color: cs.color, borderBottomColor: cs.borderBottomColor, linkColor };`);
}

// ── Word type colours (spec 006) ──────────────────────────────────────

export interface WordTypeLinkSeen {
	text: string;
	/** First word of the line or block holding the link (the fixture's ASCII marker). */
	marker: string;
	/** `data-mnb-word-type`, null without it. */
	wordType: string | null;
	/** `aria-label`, null without it. */
	label: string | null;
	/** `aria-description` (the word type, spec 006 ADR-6), null without it. */
	description: string | null;
	/** A `title` attribute would add a native tooltip (spec 006 ADR-6: never set). */
	hasTitle: boolean;
	ambiguous: boolean;
	/** The inline `--mnb-word-type-color` (a custom colour), "" without one. */
	customColor: string;
	/** Computed text colour. */
	color: string;
	/** `var(--link-color)` as computed in the view, to compare with `color`. */
	linkColor: string;
	/** `var(--link-color-hover)` as computed in the view, to compare with the hover colour. */
	linkHoverColor: string;
	/** Computed colour of the underline (the bottom border; takes `currentcolor`). */
	borderBottomColor: string;
	/** Computed style of the underline: `dotted` for a single target, `double` for `.mnb-ambiguous`. */
	borderBottomStyle: string;
	/** Inside an element with the `manabi-plain` class (the note's cssclasses). */
	plain: boolean;
	/** `var(--text-normal)` as computed in the view (the theme fallback mixes the link colour with it). */
	textColor: string;
	/** Computed background colour of the link and of each ancestor up to `<html>`, innermost first (contrast.ts resolves the opaque one). */
	backgrounds: string[];
	/** Inside a callout (`.callout`). */
	inCallout: boolean;
}

export interface WordTypeLinksSeen {
	links: WordTypeLinkSeen[];
	/** Elements under the roots carrying `data-mnb-word-type` that are not automatic links (must be none). */
	strays: string[];
}

/**
 * Every automatic link under the visible matches of `rootSelector` with its
 * word type attribute, accessible name and description, custom colour, computed colour and
 * underline (bottom border colour and style) next to the view's link and
 * link hover colours. The colour probe goes into the root
 * itself (never into CodeMirror's content) and is removed again.
 */
export function wordTypeLinksSnippet(rootSelector: string): string {
	return sync(`const roots = [...document.querySelectorAll(${lit(rootSelector)})].filter(__visible);
	const links = [];
	const strays = [];
	for (const root of roots) {
		const probe = root.ownerDocument.createElement("span");
		probe.setAttribute("data-mnb-color-probe", "");
		probe.style.color = "var(--link-color)";
		root.appendChild(probe);
		const linkColor = __win(root).getComputedStyle(probe).color;
		probe.style.color = "var(--link-color-hover)";
		const linkHoverColor = __win(root).getComputedStyle(probe).color;
		probe.style.color = "var(--text-normal)";
		const textColor = __win(root).getComputedStyle(probe).color;
		probe.remove();
		for (const a of root.querySelectorAll("a.mnb-auto-link")) {
			const block = a.closest(".cm-line, p, li, td, th, h1, h2, h3, h4, h5, h6, blockquote");
			const backgrounds = [];
			for (let el = a; el; el = el.parentElement) backgrounds.push(__win(el).getComputedStyle(el).backgroundColor);
			const style = __win(a).getComputedStyle(a);
			links.push({
				text: __text(a),
				marker: block ? (__text(block).split(" ")[0] || "") : "",
				wordType: a.getAttribute("data-mnb-word-type"),
				label: a.getAttribute("aria-label"),
				description: a.getAttribute("aria-description"),
				hasTitle: a.hasAttribute("title"),
				ambiguous: a.classList.contains("mnb-ambiguous"),
				customColor: a.style.getPropertyValue("--mnb-word-type-color").trim(),
				color: style.color,
				linkColor,
				linkHoverColor,
				borderBottomColor: style.borderBottomColor,
				borderBottomStyle: style.borderBottomStyle,
				plain: a.closest(".manabi-plain") !== null,
				textColor,
				backgrounds,
				inCallout: a.closest(".callout") !== null,
			});
		}
		for (const el of root.querySelectorAll("[data-mnb-word-type]")) if (!el.matches("a.mnb-auto-link")) strays.push(__name(el));
	}
	return { links, strays };`);
}

/** The style element of {@link themeColoursRemovedSnippet}. */
export const NO_THEME_COLOURS_ID = "mnb-no-theme-colours";

/**
 * Emulates a theme without `--color-blue/orange/purple/cyan` (spec 006
 * SDD-9 fallback) in every window: a style that sets them to `initial`
 * (the guaranteed-invalid value, so `var()` takes its fallback) on every
 * element; `on: false` removes it. Returns the computed colour of
 * `var(--color-blue, rgb(1, 2, 3))` in the main window: `rgb(1, 2, 3)` while
 * the variables are removed.
 */
export function themeColoursRemovedSnippet(on: boolean): string {
	return sync(`for (const d of __docs()) {
		d.getElementById(${lit(NO_THEME_COLOURS_ID)})?.remove();
		if (!${lit(on)}) continue;
		const style = d.createElement("style");
		style.id = ${lit(NO_THEME_COLOURS_ID)};
		style.textContent = ":root, :root * { --color-blue: initial !important; --color-orange: initial !important; --color-purple: initial !important; --color-cyan: initial !important; }";
		d.head.appendChild(style);
	}
	const probe = document.createElement("span");
	probe.style.color = "var(--color-blue, rgb(1, 2, 3))";
	document.body.appendChild(probe);
	const blue = getComputedStyle(probe).color;
	probe.remove();
	return blue;`);
}

/** Texts of every visible tooltip (Obsidian's `.tooltip`) in any window. */
export function tooltipsSnippet(): string {
	return sync(`return __all(".tooltip").filter(__visible).map((t) => __text(t));`);
}

export interface ColourPickerSeen {
	/** The picker's value (`#rrggbb`). */
	value: string;
	disabled: boolean;
	/** Computed colour of the type's visible legend span in the settings, "" without one. */
	legendColor: string;
}

/**
 * The colour picker named `label` (aria-label, e.g. "Verbs colour") in the
 * open settings, with the computed colour of the visible legend span of
 * `wordType`; null when the picker is not shown.
 */
export function colourPickerSnippet(label: string, wordType: string): string {
	return sync(`const root = __settingsRoot();
	if (!root) return null;
	const input = [...root.querySelectorAll('input[type="color"]')].filter(__visible).find((i) => i.getAttribute("aria-label") === ${lit(label)});
	if (!input) return null;
	const legend = [...root.querySelectorAll(".mnb-word-type-legend span[data-mnb-word-type]")].filter(__visible).find((s) => s.getAttribute("data-mnb-word-type") === ${lit(wordType)});
	return { value: input.value, disabled: input.disabled, legendColor: legend ? __win(legend).getComputedStyle(legend).color : "" };`);
}

/** The events a native colour picker fires: `input` on every step of a drag, `change` once the pick is committed. */
export type ColourPickEvent = "input" | "change";

/**
 * Sets the picker named `label` to `value` and fires `events` in order: one
 * drag step is `["input"]`, the last step `["input", "change"]`, as the native
 * picker does; false without the picker.
 */
export function pickColourSnippet(label: string, value: string, events: readonly ColourPickEvent[] = ["input"]): string {
	return sync(`const root = __settingsRoot();
	const input = root ? [...root.querySelectorAll('input[type="color"]')].filter(__visible).find((i) => i.getAttribute("aria-label") === ${lit(label)}) : null;
	if (!input) return false;
	Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set.call(input, ${lit(value)});
	for (const type of ${JSON.stringify(events)}) input.dispatchEvent(new (__win(input).Event)(type, { bubbles: true }));
	return true;`);
}

export interface StripEntrySeen {
	number: string;
	title: string;
	kind: string;
	/** `data-href`: the entry's link text. */
	href: string;
}

export interface TargetStripSeen {
	shown: boolean;
	entries: StripEntrySeen[];
	rect: Box | null;
	zIndex: string;
}

/** The target strip (`.mnb-target-strip`) in any window; a hidden strip is detached, so `shown` is false then. */
export function targetStripSnippet(): string {
	return sync(`const strip = __all(".mnb-target-strip").filter(__visible)[0];
	if (!strip) return { shown: false, entries: [], rect: null, zIndex: "" };
	const entries = [...strip.querySelectorAll(".mnb-target-entry")].map((e) => {
		const c = e.cloneNode(true);
		const number = c.querySelector(".mnb-target-entry-number");
		const kind = c.querySelector(".mnb-target-entry-kind");
		const n = __text(number);
		const k = __text(kind).replace(/^·/, "").trim();
		if (number) number.remove();
		if (kind) kind.remove();
		return { number: n, title: __text(c), kind: k, href: e.getAttribute("data-href") || "" };
	});
	const r = strip.getBoundingClientRect();
	return { shown: true, entries, rect: { x: r.x, y: r.y, width: r.width, height: r.height }, zIndex: __win(strip).getComputedStyle(strip).zIndex };`);
}

export interface StripEntryLayout {
	/** `data-href`: the entry's link text. */
	href: string;
	/** Top of the entry's box: entries on one row share it. */
	top: number;
	/** Computed on the entry, which carries the ellipsis (styles.css `.mnb-target-entry`). */
	textOverflow: string;
	whiteSpace: string;
	/** Wider than its box: the text is cut and the ellipsis shows. */
	overflows: boolean;
}

/** How the visible target strip lays out its entries: row and ellipsis per entry; [] without a strip. */
export function stripEntriesLayoutSnippet(): string {
	return sync(`const strip = __all(".mnb-target-strip").filter(__visible)[0];
	if (!strip) return [];
	return [...strip.querySelectorAll(".mnb-target-entry")].map((e) => {
		const css = __win(e).getComputedStyle(e);
		return { href: e.getAttribute("data-href") || "", top: Math.round(e.getBoundingClientRect().top), textOverflow: css.textOverflow, whiteSpace: css.whiteSpace, overflows: e.scrollWidth > e.clientWidth };
	});`);
}

export interface PopoverSeen {
	text: string;
	rect: Box;
	zIndex: string;
}

/** Every visible hover popover (Obsidian's page preview) in any window: its text (first 300 characters) and box. */
export function hoverPopoversSnippet(): string {
	return sync(`return __all(".popover.hover-popover").filter(__visible).map((p) => {
		const r = p.getBoundingClientRect();
		const z = __win(p).getComputedStyle(p).zIndex;
		return { text: __text(p).slice(0, 300), rect: { x: r.x, y: r.y, width: r.width, height: r.height }, zIndex: z === "auto" ? "" : z };
	});`);
}

export interface MenuSeen {
	items: string[];
	rect: Box;
	/** How many menus are visible: more than one when a menu stacked on another. */
	count: number;
}

/** The topmost visible Obsidian menu (`.menu`) in any window: its item titles; null without one. */
export function menuSnippet(): string {
	return sync(`const menus = __all(".menu").filter(__visible);
	const menu = menus[menus.length - 1];
	if (!menu) return null;
	const r = menu.getBoundingClientRect();
	return { items: [...menu.querySelectorAll(".menu-item")].map((i) => __text(i.querySelector(".menu-item-title") || i)), rect: { x: r.x, y: r.y, width: r.width, height: r.height }, count: menus.length };`);
}

export interface KeymapTop {
	/** The keys the top scope binds (null: any key). */
	keys: Array<string | null>;
	/** How many scopes lie below it. */
	below: number;
}

/**
 * The top keymap scope of the active window, where Obsidian sends a keydown
 * first (an open menu's scope binds Escape); null without the internal stack.
 */
export function keymapTopSnippet(): string {
	return sync(`const keymap = app.keymap;
	if (!keymap || typeof keymap.getWindowStack !== "function") return null;
	const stack = keymap.getWindowStack(typeof activeWindow !== "undefined" ? activeWindow : window);
	if (!stack || !stack.scope) return null;
	return { keys: (stack.scope.keys || []).map((k) => k.key), below: (stack.prevScopes || []).length };`);
}

export interface KeySeen {
	key: string;
	/** tag.classes of the event target. */
	target: string;
	/** Whether a handler (Obsidian's keymap) took it. */
	defaultPrevented: boolean;
}

/** Records every keydown that reaches the main window (bubbling) until {@link keysSeenSnippet} reads them; true. */
export function recordKeysSnippet(): string {
	return sync(`const seen = [];
	const listener = (e) => seen.push({ key: e.key, target: e.target && e.target.tagName ? __name(e.target) : String(e.target), defaultPrevented: e.defaultPrevented });
	if (window.__mnbKeys) window.removeEventListener("keydown", window.__mnbKeys.listener);
	window.__mnbKeys = { seen, listener };
	window.addEventListener("keydown", listener);
	return true;`);
}

/** The keydowns {@link recordKeysSnippet} saw; stops recording ([] when none). */
export function keysSeenSnippet(): string {
	return sync(`const rec = window.__mnbKeys;
	if (!rec) return [];
	window.removeEventListener("keydown", rec.listener);
	delete window.__mnbKeys;
	return rec.seen;`);
}

/** Removes the notices on screen (one left from an earlier step would pass for a new one); resolves to how many. */
export function clearNoticesSnippet(): string {
	return sync(`const notices = __all(".notice");
	for (const n of notices) n.remove();
	return notices.length;`);
}

export interface FocusSeen {
	/** tag.classes of the focused element. */
	name: string;
	label: string;
	text: string;
}

/** The focused element of the focused window. */
export function activeElementSnippet(): string {
	return sync(`const doc = typeof activeDocument !== "undefined" ? activeDocument : document;
	const el = doc.activeElement;
	if (!el) return { name: "", label: "", text: "" };
	return { name: __name(el), label: el.getAttribute("aria-label") || "", text: __text(el).slice(0, 80) };`);
}

/** A hover link source registered with `registerHoverLinkSource` (listed in Settings → Page preview), null when missing. */
export function hoverSourceSnippet(id: string): string {
	return sync(`const sources = app.workspace && app.workspace.hoverLinkSources;
	if (!sources) return null;
	const info = sources instanceof Map ? sources.get(${lit(id)}) : sources[${lit(id)}];
	return info ? { display: info.display, defaultMod: info.defaultMod } : null;`);
}

/** The box of the `index`-th visible match of `selector` in any window, not scrolled into view (fixed elements such as the strip); null when none. */
export function boxOfSnippet(selector: string, index = 0): string {
	return sync(`const el = __all(${lit(selector)}).filter(__visible)[${lit(index)}];
	if (!el) return null;
	const r = el.getBoundingClientRect();
	return { x: r.x, y: r.y, width: r.width, height: r.height };`);
}

/** Fires a `scroll` event on the first visible match of `selector` (a note too short to scroll); false when none. */
export function dispatchScrollSnippet(selector: string): string {
	return sync(`const el = [...document.querySelectorAll(${lit(selector)})].filter(__visible)[0];
	if (!el) return false;
	el.dispatchEvent(new (__win(el).Event)("scroll"));
	return true;`);
}

export interface WordLayout {
	/** One box per line the word is laid out on (`getClientRects`), in DOM order. */
	lines: Box[];
	/** The size of the word's window. */
	viewport: { width: number; height: number };
}

/** The line boxes of the first visible match of `selector` and its window's size (strip placement checks); null when none. */
export function wordLayoutSnippet(selector: string): string {
	return sync(`const el = __all(${lit(selector)}).filter(__visible)[0];
	if (!el) return null;
	const win = __win(el);
	const lines = [...el.getClientRects()].map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
	return { lines, viewport: { width: win.innerWidth, height: win.innerHeight } };`);
}

/**
 * Narrows the paragraph (or block) holding the first visible match of
 * `selector` below the word's width but wider than one of its characters
 * (0.6 × the word, at least 1.2 characters), so every line holds one
 * character and the word wraps onto two or more lines (a width ending in
 * the middle of the word moved a two-character word whole onto the next
 * line: live run 2026-12-04); marked `data-mnb-wrapped` for
 * {@link unwrapWordSnippet}. The width is set `!important` and every
 * character boundary becomes a break opportunity (`word-break: break-all`):
 * a theme rule on the block, or Japanese line breaking that keeps the word
 * whole, would otherwise leave it on one line. Resolves to the word's line
 * count, the width set and what the block computes (width, word-break);
 * null when none.
 */
export function wrapWordSnippet(selector: string): string {
	return sync(`const el = __all(${lit(selector)}).filter(__visible)[0];
	if (!el) return null;
	const block = el.closest("p, li, .cm-line") || el.parentElement;
	if (!block) return null;
	const word = el.getBoundingClientRect();
	const perChar = word.width / Math.max(1, [...(el.textContent || "")].length);
	const width = Math.ceil(Math.max(perChar * 1.2, word.width * 0.6)) + "px";
	block.setAttribute("data-mnb-wrapped", "");
	block.style.setProperty("width", width, "important");
	block.style.setProperty("max-width", width, "important");
	block.style.setProperty("word-break", "break-all", "important");
	block.style.setProperty("overflow-wrap", "anywhere", "important");
	const computed = __win(block).getComputedStyle(block);
	return { lines: el.getClientRects().length, width, computed: { width: computed.width, wordBreak: computed.wordBreak } };`);
}

/** Restores every block {@link wrapWordSnippet} narrowed; resolves to how many. */
export function unwrapWordSnippet(): string {
	return sync(`const blocks = __all("[data-mnb-wrapped]");
	for (const b of blocks) {
		for (const prop of ["width", "max-width", "word-break", "overflow-wrap"]) b.style.removeProperty(prop);
		b.removeAttribute("data-mnb-wrapped");
	}
	return blocks.length;`);
}

/** Scrolls the first visible match of `selector` to the middle of its scroller; resolves to the scroller's `scrollTop`, null when none. */
export function centerInScrollerSnippet(selector: string): string {
	return sync(`const el = __all(${lit(selector)}).filter(__visible)[0];
	if (!el) return null;
	el.scrollIntoView({ block: "center" });
	const scroller = el.closest(".cm-scroller, .markdown-preview-view");
	return { scrollTop: scroller ? scroller.scrollTop : null };`);
}

// ── Editor and workspace (ambiguous-link tests) ───────────────────────

/** The active view's editor, or null, as a self-contained expression. */
const ACTIVE_EDITOR = `((app.workspace.activeLeaf && app.workspace.activeLeaf.view && app.workspace.activeLeaf.view.editor) || null)`;

/** The Markdown leaves showing `path`, as an expression. */
const leavesOn = (path: string) => `app.workspace.getLeavesOfType("markdown").filter((l) => l.view.file && l.view.file.path === ${lit(path)})`;

/** Focuses the active editor and puts the cursor at `line`/`ch` (0-based); true. */
export function setCursorSnippet(line: number, ch = 0): string {
	return sync(`const e = ${ACTIVE_EDITOR};
	e.focus();
	e.setCursor({ line: ${lit(line)}, ch: ${lit(ch)} });
	return true;`);
}

/** Hides Manabi's target strip and removes every hover popover, in any window; true. */
export function resetTargetsSnippet(): string {
	return sync(`const p = app.plugins.plugins.manabi;
	if (p && p.targets) p.targets.hideStrip();
	__all(".popover.hover-popover").forEach((el) => el.remove());
	return true;`);
}

/** How many Markdown leaves show `path`. */
export function leavesOnSnippet(path: string): string {
	return sync(`return ${leavesOn(path)}.length;`);
}

/** Closes every Markdown leaf showing `path`; true. */
export function closeLeavesOnSnippet(path: string): string {
	return sync(`${leavesOn(path)}.forEach((l) => l.detach());
	return true;`);
}

/** The cursor line of the first Markdown leaf showing `path`; null when none. */
export function cursorLineOnSnippet(path: string): string {
	return sync(`const leaf = ${leavesOn(path)}[0];
	return leaf ? leaf.view.editor.getCursor().line : null;`);
}

/** Screen coordinates (`left`, `bottom`) of `line`/`ch` (0-based) in the active editor; null when the line or editor is missing. */
export function coordsAtSnippet(line: number, ch: number): string {
	return sync(`try {
		const cm = ${ACTIVE_EDITOR}.cm;
		const c = cm.coordsAtPos(cm.state.doc.line(${lit(line + 1)}).from + ${lit(ch)});
		return c ? { left: c.left, bottom: c.bottom } : null;
	} catch (e) {
		return null;
	}`);
}

/** Inserts `text` at the start of `line` in the active editor; true. */
export function insertAtLineSnippet(line: number, text: string): string {
	return sync(`${ACTIVE_EDITOR}.replaceRange(${lit(text)}, { line: ${lit(line)}, ch: 0 });
	return true;`);
}

/** Undoes {@link insertAtLineSnippet} when `line` is exactly `text`; whether it did. */
export function undoInsertAtLineSnippet(line: number, text: string): string {
	return sync(`const e = ${ACTIVE_EDITOR};
	if (e.getLine(${lit(line)}) !== ${lit(text)}) return false;
	e.replaceRange("", { line: ${lit(line)}, ch: 0 }, { line: ${lit(line)}, ch: ${lit(text.length)} });
	return true;`);
}

/** Sets `line` of the active editor back to `want` when it differs; whether it holds `want` afterwards. */
export function restoreLineSnippet(line: number, want: string): string {
	return sync(`const e = ${ACTIVE_EDITOR};
	if (e.getLine(${lit(line)}) !== ${lit(want)}) e.setLine(${lit(line)}, ${lit(want)});
	return e.getLine(${lit(line)}) === ${lit(want)};`);
}

/** Brings `line` (0-based) of the active note into the rendered range: the preview in Reading view, else the editor; true. */
export function scrollToLineSnippet(line: number): string {
	return sync(`const v = app.workspace.activeLeaf.view;
	const line = ${lit(line)};
	if (v.getMode() === "preview") v.previewMode.applyScroll(line);
	else v.editor.scrollIntoView({ from: { line, ch: 0 }, to: { line, ch: 0 } }, true);
	return true;`);
}

/** Whether CodeMirror in the active editor has a composition started; false without an editor. */
export function editorComposingSnippet(): string {
	return sync(`const e = ${ACTIVE_EDITOR};
	return Boolean(e && e.cm && e.cm.compositionStarted === true);`);
}

/** Whether the active editor has the focus; false without an editor. */
export function editorHasFocusSnippet(): string {
	return sync(`const e = ${ACTIVE_EDITOR};
	return Boolean(e && e.hasFocus());`);
}

/** Blurs the active editor's content and focuses the editor again (the browser ends a composition on blur); true. */
export function refocusEditorSnippet(): string {
	return sync(`const e = ${ACTIVE_EDITOR};
	e.cm.contentDOM.blur();
	e.focus();
	return true;`);
}

/** Focuses the first match of `selector` in any window; false when none. */
export function focusSnippet(selector: string): string {
	return sync(`const el = __all(${lit(selector)})[0];
	if (!el) return false;
	el.focus();
	return true;`);
}

export interface CommandAvailability {
	/** The command's `editorCheckCallback(true, …)` for the active editor (Manabi's own decision); null without an editor or callback. */
	editorCheck: boolean | null;
	/** Whether `app.commands.listCommands()` (the command palette's list) has the command. */
	listed: boolean;
	/** The active editor: its view type and mode, and whether it has an editor. */
	active: { type: string | null; mode: string | null; hasEditor: boolean } | null;
}

/**
 * Whether command `id` is offered where the focus is, without running it:
 * its editor check for the active editor (what Obsidian asks before listing
 * or running it) and whether the palette's list has it.
 */
export function commandAvailabilitySnippet(id: string): string {
	return sync(`const c = app.commands.findCommand(${lit(id)});
	const v = app.workspace.activeEditor || null;
	const active = v ? { type: typeof v.getViewType === "function" ? v.getViewType() : null, mode: typeof v.getMode === "function" ? v.getMode() : null, hasEditor: !!v.editor } : null;
	const editorCheck = c && typeof c.editorCheckCallback === "function" && v && v.editor ? c.editorCheckCallback(true, v.editor, v) === true : null;
	const listed = typeof app.commands.listCommands === "function" && app.commands.listCommands().some((x) => x.id === ${lit(id)});
	return { editorCheck, listed, active };`);
}

/** Runs command `id`; resolves to what `executeCommandById` returns (false when unavailable). */
export function executeCommandSnippet(id: string): string {
	return sync(`return app.commands.executeCommandById(${lit(id)});`);
}

/**
 * Captures `console.debug` calls whose first argument starts with `prefix`
 * while `run` (an expression) runs; resolves to their arguments (JSON-safe).
 */
export function captureDebugSnippet(prefix: string, run: string): string {
	return async(`const seen = [];
	const original = console.debug;
	console.debug = function (...args) {
		if (typeof args[0] === "string" && args[0].startsWith(${lit(prefix)})) seen.push(JSON.parse(JSON.stringify(args)));
		return original.apply(this, args);
	};
	try { await (${run}); } finally { console.debug = original; }
	return seen;`);
}

// ── Settings ──────────────────────────────────────────────────────────

/** Closes Obsidian's settings if they are open; true when a close was called. */
export function closeSettingsSnippet(): string {
	return sync(`const root = __settingsRoot();
	if (!app.setting || typeof app.setting.close !== "function" || root === null) return false;
	const doc = root.ownerDocument;
	app.setting.close();
	// Obsidian 1.15 desktop shows the settings in a window of their own, which close() can leave open.
	const win = doc.defaultView;
	if (doc !== document && win && !win.closed && !__popoutDocs().includes(doc) && typeof win.close === "function") win.close();
	return true;`);
}

/** Properties the settings layout probe reports from matching rules. */
export const LAYOUT_PROPS = ["max-width", "width", "margin", "margin-left", "margin-right", "padding", "padding-left", "padding-right"] as const;

export interface LayoutRule {
	selector: string;
	/** The {@link LAYOUT_PROPS} the rule sets. */
	props: Record<string, string>;
	/** Stylesheet href, else its owner node (`style#id`, `link[…]`), else "inline"; with the enclosing @media/@supports. */
	source: string;
}

export interface LayoutElement {
	role: "content" | "first child" | "first row";
	el: string;
	left: number;
	width: number;
	maxWidth: string;
	marginLeft: string;
	paddingLeft: string;
	/** Rules in the window's stylesheets that match the element and set one of {@link LAYOUT_PROPS}: the last 40 in sheet order, where the cascade winners are. */
	rules: LayoutRule[];
}

export interface SettingsLayout {
	/** The active settings tab's name. */
	tab: string;
	elements: LayoutElement[];
	/** Stylesheets whose rules could not be read (cross-origin). */
	unreadable: string[];
}

/**
 * Where the open settings put their content column and why (to tell
 * Obsidian's own layout from Manabi's styles): for `.vertical-tab-content`,
 * its first child and its first `.setting-item`, the box, the computed
 * max-width / margin-left / padding-left, and the stylesheet rules that set
 * width, margins or padding on them, with their source. Rules inside
 * @media / @supports blocks are included; nested CSS rules and @import-ed
 * sheets are not recursed.
 */
export function settingsLayoutSnippet(): string {
	return sync(`const root = __settingsRoot();
	if (!root) return { tab: "", elements: [], unreadable: [] };
	const doc = root.ownerDocument;
	const view = doc.defaultView || window;
	const PROPS = ${lit(LAYOUT_PROPS)};
	const sourceOf = (sheet) => {
		if (sheet.href) return sheet.href;
		const n = sheet.ownerNode || [...doc.querySelectorAll("style, link")].find((x) => x.sheet === sheet);
		if (!n || !n.tagName) return "inline";
		if (n.id) return n.tagName.toLowerCase() + "#" + n.id;
		const attrs = [...n.attributes].map((a) => a.name + "=" + a.value).join(" ");
		return n.tagName.toLowerCase() + (attrs ? "[" + attrs + "]" : "");
	};
	const unreadable = [];
	const rules = [];
	const collect = (list, source, group) => {
		for (const r of list) {
			if (r.selectorText !== undefined) rules.push({ rule: r, source: group ? source + " (" + group + ")" : source });
			else if (r.cssRules) collect(r.cssRules, source, r.media ? "@media " + r.media.mediaText : r.conditionText ? "@supports " + r.conditionText : group);
		}
	};
	for (const sheet of [...doc.styleSheets]) {
		let list = null;
		try { list = sheet.cssRules; } catch (e) { list = null; }
		if (list) collect(list, sourceOf(sheet), "");
		else unreadable.push(sourceOf(sheet));
	}
	const matching = (el) => rules
		.filter(({ rule }) => { try { return el.matches(rule.selectorText); } catch (e) { return false; } })
		.map(({ rule, source }) => ({ selector: rule.selectorText, props: Object.fromEntries(PROPS.map((p) => [p, rule.style.getPropertyValue(p)]).filter(([, v]) => v !== "")), source }))
		.filter((r) => Object.keys(r.props).length > 0)
		.slice(-40);
	const describe = (role, el) => {
		const box = el.getBoundingClientRect();
		let cs = null;
		try { cs = view.getComputedStyle(el); } catch (e) { cs = null; }
		const get = (p) => (cs ? cs[p] : "");
		return { role, el: __name(el), left: Math.round(box.left), width: Math.round(box.width), maxWidth: get("maxWidth"), marginLeft: get("marginLeft"), paddingLeft: get("paddingLeft"), rules: matching(el) };
	};
	const content = root.matches(".vertical-tab-content") ? root : root.querySelector(".vertical-tab-content");
	const nav = root.querySelector(".vertical-tab-nav-item.is-active");
	const parts = content ? [["content", content], ["first child", content.firstElementChild], ["first row", content.querySelector(".setting-item")]] : [];
	return { tab: __text(nav), elements: parts.filter(([, el]) => el).map(([role, el]) => describe(role, el)), unreadable };`);
}

/** Each template row on the settings' Templates page: label, status (`mnb-template-status-<status>`, "" while loading), button. */
export function templateRowsSnippet(): string {
	return sync(`const root = __settingsRoot();
	if (!root) return [];
	return [...root.querySelectorAll(".setting-item")].filter((r) => r.querySelector(".mnb-template-status")).map((r) => {
		const chip = r.querySelector(".mnb-template-status");
		const cls = [...chip.classList].find((c) => c.startsWith("mnb-template-status-"));
		const button = r.querySelector(".setting-item-control button");
		return { name: __text(r.querySelector(".setting-item-name")), status: cls ? cls.slice("mnb-template-status-".length) : "", button: button ? __label(button) : "" };
	});`);
}

/**
 * Everything that tells where Obsidian put its settings window (for a failed
 * open): the settings object's keys and flags, its elements, the main
 * window's body children, elements with "setting" in their class, popouts.
 */
export function settingsProbeSnippet(): string {
	return sync(`const s = app.setting;
	const info = (el) => (el ? { tag: el.tagName, cls: String(el.className), connected: el.isConnected, mainDocument: el.ownerDocument === document, parent: el.parentElement ? el.parentElement.tagName + "." + String(el.parentElement.className) : null } : null);
	const name = __name;
	let remoteWindows = null;
	try { const remote = typeof window.require === "function" ? window.require("@electron/remote") : null; remoteWindows = remote ? remote.BrowserWindow.getAllWindows().map((w) => w.getTitle()) : null; } catch (e) { remoteWindows = "unavailable: " + e.message; }
	return {
		exists: !!s,
		keys: s ? Object.keys(s).slice(0, 60) : [],
		methods: s ? Object.getOwnPropertyNames(Object.getPrototypeOf(s)).slice(0, 60) : [],
		flags: s ? Object.fromEntries(Object.entries(s).filter(([, v]) => ["boolean", "string", "number"].includes(typeof v))) : {},
		containerEl: info(s && s.containerEl),
		modalEl: info(s && s.modalEl),
		contentEl: info(s && s.contentEl),
		root: (() => { const r = __settingsRoot(); return r ? name(r) : null; })(),
		bodyChildren: [...document.body.children].map(name),
		settingClassed: [...document.querySelectorAll('[class*="setting"]')].slice(0, 20).map(name),
		verticalTabContent: !!document.querySelector(".vertical-tab-content"),
		popouts: app.workspace.floatingSplit ? (app.workspace.floatingSplit.children || []).length : null,
		remoteWindows,
	};`);
}

/** Opens Obsidian's settings, at Manabi's tab or at the first tab. */
export function openSettingsSnippet(tab: "manabi" | "first"): string {
	return sync(`app.setting.open();
	if (${lit(tab)} === "manabi") app.setting.openTabById("manabi");
	return true;`);
}

export interface SettingRowClick extends ClickResult {
	/** The group heading of every visible row named so ("" outside a headed group), in document order. */
	matches: string[];
}

/**
 * Activates the setting row named `name` in the settings content: its button
 * or clickable icon, else the row itself (rows with a dialog action). With
 * `group`, only a row of the setting group headed `group`: a name such as
 * "Vocab" also names other rows (the Linking page's target order).
 */
export function clickSettingRowSnippet(name: string, group?: string): string {
	return sync(`const scope = __settingsRoot() || document;
	const rows = [...scope.querySelectorAll(".setting-item")].filter(__visible);
	const headingOf = (row) => {
		const g = row.closest(".setting-group");
		const h = g ? g.querySelector(".setting-item-heading .setting-item-name") : null;
		return __text(h);
	};
	const named = rows.filter((r) => __text(r.querySelector(".setting-item-name")) === ${lit(name)} && !r.classList.contains("setting-item-heading"));
	const matches = named.map(headingOf);
	const group = ${lit(group ?? null)};
	const row = named.find((r) => group === null || headingOf(r) === group);
	if (!row) return { clicked: false, labels: rows.map((r) => __text(r.querySelector(".setting-item-name"))).filter(Boolean), matches };
	const target = row.querySelector(".setting-item-control button, .setting-item-control .clickable-icon, button, .clickable-icon") || row;
	target.click();
	return { clicked: true, labels: [target === row ? "(row)" : __label(target)], matches };`);
}

/** Types `text` into the first visible input matching `selector` in the top modal, or in the settings (input event, as typing does). */
export function typeInModalSnippet(selector: string, text: string, scope: "modal" | "settings" = "modal"): string {
	return sync(`const modal = ${scope === "settings" ? "__settingsRoot()" : "__topModal()"};
	const input = modal ? [...modal.querySelectorAll(${lit(selector)})].filter(__visible)[0] : null;
	if (!input) return false;
	input.focus();
	__typeValue(input, ${lit(text)});
	return true;`);
}

// ── Diagnostics ───────────────────────────────────────────────────────

export interface WorkspaceState {
	layoutReady: boolean;
	/** Documents searched: the main window, the focused one, the settings' window, popouts. */
	documents: number;
	/** `app.isMobile` (null when absent) and the `EmulateMobile` flag of `app.emulateMobile`. */
	isMobile: { app: boolean | null; emulated: string | null };
	/** Each open modal: container and modal classes, title. */
	modals: Array<{ container: string; modal: string; title: string }>;
	settingsOpen: boolean;
	active: { type: string; file: string | null; mode: string | null } | null;
	/** `type:file` of every leaf. */
	leaves: string[];
	notices: string[];
	/** Theme and platform classes of `body` (is-mobile, is-phone, theme-dark…). */
	body: string[];
	indexState: string | null;
}

/** What the window shows, for a failed wait: modals, active leaf, leaves, notices, body classes, index state. */
export function workspaceStateSnippet(): string {
	return sync(`const ws = app.workspace;
	const leafInfo = (leaf) => { const v = leaf && leaf.view; return v ? { type: v.getViewType(), file: v.file ? v.file.path : null, mode: typeof v.getMode === "function" ? v.getMode() : null } : null; };
	const leaves = [];
	if (typeof ws.iterateAllLeaves === "function") ws.iterateAllLeaves((l) => { const i = leafInfo(l); if (i) leaves.push(i.type + ":" + (i.file || "")); });
	const services = app.plugins && app.plugins.plugins && app.plugins.plugins.manabi ? app.plugins.plugins.manabi.services : null;
	return {
		layoutReady: ws.layoutReady === true,
		documents: __docs().length,
		isMobile: { app: app.isMobile === undefined ? null : app.isMobile === true, emulated: (() => { try { return localStorage.getItem("EmulateMobile"); } catch (e) { return null; } })() },
		modals: __all(".modal-container").map((c) => { const m = c.querySelector(".modal, .prompt"); return { container: String(c.className), modal: m ? String(m.className) : "", title: __text(m && m.querySelector(".modal-title")) }; }),
		settingsOpen: __settingsRoot() !== null,
		active: leafInfo(ws.activeLeaf),
		leaves,
		notices: __all(".notice").map(__text),
		body: String(document.body.className).split(/\\s+/).filter((c) => /^(is-|theme-|mod-)/.test(c)),
		indexState: services && services.index ? services.index.state : null,
	};`);
}

// ── Input event log ───────────────────────────────────────────────────

export interface InputEventSeen {
	type: string;
	/** keydown: key, isComposing, keyCode, defaultPrevented; composition and input: data. */
	detail: string;
}

/**
 * Starts recording composition, key and input events on a field of the
 * active form (capture phase, so the form's own handlers cannot hide them);
 * read the log with {@link inputEventsSnippet}. False when the field has no input.
 */
export function recordInputEventsSnippet(fieldId: string): string {
	return sync(`const input = (() => { const r = __row(__formRoot(), ${lit(fieldId)}); return r ? r.querySelector("input, textarea") : null; })();
	if (!input) return false;
	const log = [];
	window.__mnbInputLog = log;
	// Every keydown that reaches the page at all, wherever it is targeted (a shortcut swallowed before it shows up as missing here).
	if (!window.__mnbDocKeys) {
		window.__mnbDocKeys = true;
		document.addEventListener("keydown", (e) => {
			const detail = e.key + " meta=" + e.metaKey + " ctrl=" + e.ctrlKey + " target=" + (e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "?");
			queueMicrotask(() => { if (window.__mnbInputLog) window.__mnbInputLog.push({ type: "document-keydown", detail }); });
		}, true);
	}
	for (const type of ["compositionstart", "compositionupdate", "compositionend", "keydown", "input"]) {
		input.addEventListener(type, (e) => {
			const detail = type === "keydown" ? e.key + " composing=" + e.isComposing + " keyCode=" + e.keyCode + " meta=" + e.metaKey + " ctrl=" + e.ctrlKey : String(e.data ?? "");
			queueMicrotask(() => log.push({ type, detail: type === "keydown" ? detail + " prevented=" + e.defaultPrevented : detail }));
		}, true);
	}
	return true;`);
}

/**
 * Dispatches a keydown for `key` with Cmd (macOS) or Ctrl held on the
 * focused element, as the browser does for a shortcut, for when CDP cannot
 * deliver it (macOS keeps Cmd shortcuts for the app menu). `composing`
 * marks it as an IME key (`isComposing`, keyCode 229), as a platform IME
 * delivers keys during a composition. Returns whether the event was
 * cancelled (a handler acted on it).
 */
export function modKeydownSnippet(key: string, mac: boolean, composing = false): string {
	return sync(`const target = document.activeElement || document.body;
	const event = new (__win(target).KeyboardEvent)("keydown", { key: ${lit(key)}, code: ${lit(key)}, metaKey: ${lit(mac)}, ctrlKey: ${lit(!mac)}, isComposing: ${lit(composing)}, bubbles: true, cancelable: true });
	if (${lit(composing)}) Object.defineProperty(event, "keyCode", { value: 229 });
	target.dispatchEvent(event);
	return event.defaultPrevented;`);
}

/** The events recorded since {@link recordInputEventsSnippet}. */
export function inputEventsSnippet(): string {
	return sync(`return window.__mnbInputLog ? [...window.__mnbInputLog] : [];`);
}

/**
 * Ends a composition the IME left open: dispatches `compositionend` with the
 * field's text on the focused input, as a platform IME does on commit. True
 * when it dispatched one.
 */
export function endCompositionSnippet(): string {
	return sync(`const input = document.activeElement;
	if (!input || !("value" in input)) return false;
	input.dispatchEvent(new (__win(input).CompositionEvent)("compositionend", { bubbles: true, data: input.value }));
	return true;`);
}

// ── Settings search ───────────────────────────────────────────────────

/** Elements that may hold the settings search results (Obsidian has not documented their classes). */
const RESULT_SCOPE = '[class*="search"], [class*="result"], [class*="suggestion"]';

/** How a settings search hit is chosen; tried in this order until the setting shows. */
export type ResultActivation = "click" | "pointer";

export interface SearchResultClick {
	clicked: boolean;
	/** The hit chosen ("<tab label> › <text>"), or the hits seen when none matched. */
	seen: string[];
	/** Whether the hit is in the main window's document (CDP mouse events reach only that one). */
	mainDocument: boolean;
	/** Centre of the hit in its window, for a CDP mouse click. */
	center: { x: number; y: number } | null;
}

/** The settings search hits (Obsidian 1.15.0: `.setting-search-result-item` inside a group whose `.setting-search-result-tab-label` names the tab). */
const SEARCH_HITS = String.raw`
	const __hits = (name) => {
		const wanted = name.toLowerCase();
		const hits = [];
		for (const group of __all(".setting-search-result-group")) {
			const label = __text(group.querySelector(".setting-search-result-tab-label"));
			for (const item of group.querySelectorAll(".setting-search-result-item")) hits.push({ item, label, text: __text(item) });
		}
		const rank = (h) => (h.label === "Manabi" ? 0 : 10) + (h.text.toLowerCase() === wanted ? 0 : h.text.toLowerCase().startsWith(wanted) ? 1 : 5);
		return { all: hits, best: hits.filter((h) => h.text.toLowerCase().includes(wanted)).sort((a, b) => rank(a) - rank(b))[0] || null };
	};
`;

/**
 * Chooses the settings search hit for `name` (exact text first, then
 * starts-with, in the Manabi group first): `click` calls `element.click()`,
 * `pointer` dispatches pointer and mouse down/up and click at its centre in
 * its own window. Also reports where the hit is, for a CDP mouse click.
 */
export function activateSearchResultSnippet(name: string, how: ResultActivation): string {
	return sync(`${SEARCH_HITS}
	const { all, best } = __hits(${lit(name)});
	if (!best) return { clicked: false, seen: all.map((h) => h.label + " › " + h.text), mainDocument: false, center: null };
	const item = best.item;
	item.scrollIntoView({ block: "center" });
	const r = item.getBoundingClientRect();
	const center = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
	if (${lit(how)} === "click") item.click();
	else {
		const W = __win(item);
		for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
			const Ctor = type.startsWith("pointer") && W.PointerEvent ? W.PointerEvent : W.MouseEvent;
			item.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, clientX: center.x, clientY: center.y, button: 0, buttons: type.endsWith("down") ? 1 : 0 }));
		}
	}
	return { clicked: true, seen: [best.label + " › " + best.text], mainDocument: item.ownerDocument === document, center };`);
}

export interface SearchKeyResult {
	/** False when no search input was found. */
	sent: boolean;
	/** Text of the hit marked selected after the key, or null. */
	selected: string | null;
}

/** Classes Obsidian may use to mark the keyboard-selected hit. */
const SELECTED = /\b(is-selected|is-active|mod-selected|is-focused|has-focus)\b/;

/**
 * Sends `key` (keydown + keyup) to the settings search input in its own
 * window, as typing would, and reports which hit is marked selected then.
 */
export function searchKeySnippet(key: string): string {
	return sync(`${SEARCH_HITS}
	const input = __all(".setting-search-container input, .search-input-container input").filter(__visible)[0];
	if (!input) return { sent: false, selected: null };
	input.focus();
	const W = __win(input);
	for (const type of ["keydown", "keyup"]) input.dispatchEvent(new W.KeyboardEvent(type, { key: ${lit(key)}, code: ${lit(key)}, bubbles: true, cancelable: true }));
	const selected = __hits("").all.find((h) => ${SELECTED}.test(String(h.item.getAttribute("class"))));
	return { sent: true, selected: selected ? selected.text : null };`);
}

export interface SettingShown {
	/** Label of the active settings tab. */
	tab: string;
	/** Whether a visible setting row carries `name`. */
	row: boolean;
}

/** The active settings tab and whether the row `name` is visible in the settings. */
export function settingShownSnippet(name: string): string {
	return sync(`const root = __settingsRoot();
	if (!root) return { tab: "", row: false };
	const tab = root.querySelector(".vertical-tab-nav-item.is-active");
	const row = [...root.querySelectorAll(".setting-item-name")].some((n) => __visible(n) && __text(n) === ${lit(name)});
	return { tab: __text(tab), row };`);
}

/** What the settings search shows: the focused element, the search containers and their text (for a failure message). */
export function settingsSearchProbeSnippet(): string {
	return sync(`const name = __name;
	const active = __docs().map((d) => d.activeElement).filter(Boolean).map((el) => name(el) + (el.value !== undefined ? " value=" + JSON.stringify(el.value) : ""));
	return {
		active,
		containers: __all(${lit(RESULT_SCOPE)}).filter(__visible).slice(0, 15).map((el) => ({ el: name(el), children: el.children.length, text: __text(el).slice(0, 200) })),
	};`);
}

/**
 * Session-level helpers of the live end-to-end tests (plan T7.3): run a
 * command, drive forms and modals, open notes in a mode, send real mouse and
 * key input over CDP, read the vault on disk. Every wait polls with a small
 * timeout and fails with what it expected and the last state it saw.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { connectMarkedTarget, markToken } from "./capture";
import { listTargets } from "./cdp";
import { CleanupStack, type Cleanup } from "./cleanups";
import type { LiveSession } from "./harness";
import {
	centerOfSnippet,
	clickBackdropsSnippet,
	clickButtonSnippet,
	focusTopDialogSnippet,
	openContainersSnippet,
	type EscapeTarget,
	formStateSnippet,
	lit,
	markWindowSnippet,
	markedSettingsWindowSnippet,
	type MarkedSettingsWindow,
	modalsSnippet,
	unmarkWindowSnippet,
	type MarkResult,
	noticesSnippet,
	openSettingsSnippet,
	setFieldSnippet,
	setLabeledCheckSnippet,
	type ClickResult,
	type FormState,
	type ModalState,
	type Scope,
	type SetFieldResult,
	SETTINGS_OPEN,
	MANABI_TAB_SHOWN,
	SETTINGS_ROOT,
	DOCUMENTS,
	closeSettingsSnippet,
	settingsProbeSnippet,
	workspaceStateSnippet,
	type WorkspaceState,
} from "./page";
import { waitFor } from "./wait";

/** Default wait for UI reactions (form refresh, index update, modal step). */
export const UI_TIMEOUT_MS = 10_000;
/** One poll of a wait: a renderer that does not answer within this is reported, not waited on. */
const PROBE_TIMEOUT_MS = 5_000;

/** How long the settings' own window may take to close before it is closed over CDP. */
const SETTINGS_WINDOW_CLOSE_MS = 3_000;
/** `Page.close` answers at once or not at all (the page may go before it replies). */
const PAGE_CLOSE_MS = 1_000;
/** How long one close step (Escape, backdrop click) may take before the next one is tried. */
const CLOSE_STEP_MS = 1_000;

/** CDP modifier bits. */
export const MODIFIER = { alt: 1, ctrl: 2, meta: 4, shift: 8 } as const;

/** Mod = Cmd on macOS, Ctrl elsewhere (Obsidian's `Mod`). */
export const MOD = process.platform === "darwin" ? MODIFIER.meta : MODIFIER.ctrl;

export const ENTER = { key: "Enter", code: "Enter", keyCode: 13, text: "\r" } as const;
export const ESCAPE = { key: "Escape", code: "Escape", keyCode: 27 } as const;
export const TAB = { key: "Tab", code: "Tab", keyCode: 9 } as const;

export type MouseType = "mouseMoved" | "mousePressed" | "mouseReleased";
export type MouseButton = "left" | "middle" | "right";

/** Chromium's pressed-buttons mask (`MouseEvent.buttons`) of each button. */
const BUTTON_MASK: Record<MouseButton, number> = { left: 1, right: 2, middle: 4 };

/** `Input.dispatchMouseEvent` parameters: a move carries no button; a press holds `button` down, a release lets it go. */
export function mouseEventParams(type: MouseType, x: number, y: number, modifiers = 0, button: MouseButton = "left"): Record<string, unknown> {
	const moved = type === "mouseMoved";
	return {
		type,
		x,
		y,
		modifiers,
		button: moved ? "none" : button,
		buttons: type === "mousePressed" ? BUTTON_MASK[button] : 0,
		clickCount: moved ? 0 : 1,
	};
}

export type NoteMode = "live" | "source" | "preview";

const MODE_STATE: Record<NoteMode, Record<string, unknown>> = {
	live: { mode: "source", source: false },
	source: { mode: "source", source: true },
	preview: { mode: "preview" },
};

const show = (value: unknown): string => JSON.stringify(value, null, 1)?.slice(0, 4000) ?? String(value);

export class Driver {
	/** Undo steps of the running screenshot scenario; the runner drains them after each scenario. */
	readonly cleanups = new CleanupStack();
	/** Whether the first settings-window state other than "closed" has been logged. */
	private settingsWindowLogged = false;

	constructor(readonly session: LiveSession) {}

	/** Registers an undo for a change just made (screenshot scenarios); it runs even if the scenario fails later. */
	onCleanup(cleanup: Cleanup): void {
		this.cleanups.add(cleanup);
	}

	get cdp(): LiveSession["cdp"] {
		return this.session.cdp;
	}

	get vaultPath(): string {
		return this.session.vaultPath;
	}

	eval<T>(expression: string, timeoutMs = UI_TIMEOUT_MS * 3): Promise<T> {
		return this.cdp.evaluate<T>(expression, { timeoutMs });
	}

	/** What the window shows (for failure messages); a note instead when the renderer does not answer. */
	async diagnose(): Promise<WorkspaceState | string> {
		return this.eval<WorkspaceState>(workspaceStateSnippet(), PROBE_TIMEOUT_MS).catch((e: unknown) => `(no answer from the window: ${e instanceof Error ? e.message : String(e)})`);
	}

	/**
	 * Polls `probe` until `accept` holds; the timeout error names `what` and
	 * shows the last value seen (or the probe's last error) and the window state.
	 */
	async until<T>(probe: () => Promise<T>, accept: (value: T) => boolean, what: string, timeoutMs = UI_TIMEOUT_MS): Promise<T> {
		let last: unknown = "(never read)";
		try {
			return await waitFor(
				async () => {
					try {
						const value = await probe();
						last = value;
						return accept(value) ? { value } : null;
					} catch (e) {
						last = `error: ${e instanceof Error ? e.message : String(e)}`;
						return null;
					}
				},
				{ timeoutMs, intervalMs: 150, what },
			).then((hit) => hit.value);
		} catch (e) {
			throw new Error(`${e instanceof Error ? e.message : String(e)}\nLast seen: ${show(last)}\nWindow: ${show(await this.diagnose())}`);
		}
	}

	/** Polls a page expression until it is truthy. */
	untilTrue(expression: string, what: string, timeoutMs = UI_TIMEOUT_MS): Promise<unknown> {
		return this.until(() => this.eval<unknown>(expression, PROBE_TIMEOUT_MS), Boolean, what, timeoutMs);
	}

	// ── Commands and plugin ────────────────────────────────────────────

	async command(id: string): Promise<void> {
		const ran = await this.eval<boolean>(`app.commands.executeCommandById(${lit(id)})`);
		if (ran !== true) {
			const ids = await this.eval<string[]>(`Object.keys(app.commands.commands).filter((id) => id.startsWith("manabi:"))`);
			throw new Error(`Command ${id} did not run (missing, or unavailable here). Manabi commands: ${ids.join(", ")}`);
		}
	}

	/** Disables and enables Manabi: a plugin reload as after an Obsidian restart, without a new window. */
	async reloadPlugin(): Promise<void> {
		await this.eval(`app.plugins.disablePlugin("manabi").then(() => app.plugins.enablePlugin("manabi"))`);
		await this.untilTrue(`app.plugins.plugins.manabi?.services != null`, "Manabi loaded again");
	}

	/** Resolves once the vault index is ready (polls its state; never awaits a promise in the page). */
	indexReady(timeoutMs = 30_000): Promise<unknown> {
		return this.untilTrue(`app.plugins?.plugins?.manabi?.services?.index?.state === "ready"`, "the Manabi index to be ready", timeoutMs);
	}

	/** Opens Obsidian's settings (at Manabi's tab or the first one) and waits until the dialog is in the document. */
	async openSettings(tab: "manabi" | "first"): Promise<void> {
		await this.eval(openSettingsSnippet(tab));
		try {
			await this.untilTrue(SETTINGS_OPEN, "the settings dialog");
			if (tab === "manabi") await this.untilTrue(MANABI_TAB_SHOWN, "Manabi's settings tab with its rows");
		} catch (e) {
			const probe = await this.eval<unknown>(settingsProbeSnippet(), 5_000).catch((x: unknown) => `probe failed: ${String(x)}`);
			const targets = await listTargets(this.session.port).catch(() => []);
			throw new Error(`${e instanceof Error ? e.message : String(e)}\nSettings probe: ${show(probe)}\nCDP targets: ${show(targets.map((t) => ({ type: t.type, title: t.title, url: t.url })))}`);
		}
	}

	/**
	 * Closes Obsidian's settings if they are open (also after a failed test,
	 * so they never stay open). Settings in a window of their own (1.15
	 * desktop) must see that window go; else it is closed over CDP, and a
	 * window that still stays fails here by name.
	 */
	async closeSettings(): Promise<void> {
		const token = markToken();
		try {
			const mark = await this.eval<MarkResult>(markWindowSnippet(token, "settings"), PROBE_TIMEOUT_MS).catch(() => null);
			await this.eval(closeSettingsSnippet(), 5_000).catch(() => undefined);
			if (mark?.where === "other") await this.closeMarkedWindow(token);
		} finally {
			await this.eval(unmarkWindowSnippet(), PROBE_TIMEOUT_MS).catch(() => undefined);
		}
	}

	/**
	 * Waits until the marked window no longer shows the settings: closed,
	 * hidden, or open without them (1.15 keeps its settings window after a
	 * close: the window stayed open while the settings had left it, and every
	 * second screenshot scenario timed out here). Else closes its CDP page
	 * target and waits again (throws when the settings stay). Settings inside
	 * a workspace popout (not seen on 1.15) would get that whole popout
	 * closed here. The first state other than "closed" is logged once.
	 */
	private async closeMarkedWindow(token: string): Promise<void> {
		const gone = () => this.until(() => this.eval<MarkedSettingsWindow>(markedSettingsWindowSnippet(), PROBE_TIMEOUT_MS), (state) => state !== "open", "the settings to leave their window", SETTINGS_WINDOW_CLOSE_MS);
		const state = await gone().catch(() => null);
		if (state !== null) {
			this.logSettingsWindowLeft(state);
			return;
		}
		const found = await connectMarkedTarget(this.session.port, token);
		if (found.client !== null) {
			await found.client.send("Page.close", undefined, { timeoutMs: PAGE_CLOSE_MS }).catch(() => undefined);
			found.client.close();
		}
		this.logSettingsWindowLeft(await gone());
	}

	private logSettingsWindowLeft(state: MarkedSettingsWindow): void {
		if (state === "closed" || this.settingsWindowLogged) return;
		this.settingsWindowLogged = true;
		console.log(`[live] settings closed; their window stays ${state === "hidden" ? "hidden" : "open without them"} (Obsidian keeps it)`);
	}

	// ── Modals, notices, forms ─────────────────────────────────────────

	modals(): Promise<ModalState[]> {
		return this.eval<ModalState[]>(modalsSnippet());
	}

	notices(): Promise<string[]> {
		return this.eval<string[]>(noticesSnippet());
	}

	form(): Promise<FormState> {
		return this.eval<FormState>(formStateSnippet());
	}

	async untilModal(title: string | RegExp, timeoutMs = UI_TIMEOUT_MS): Promise<ModalState> {
		const matches = (m: ModalState) => (typeof title === "string" ? m.title === title : title.test(m.title));
		const modals = await this.until(() => this.modals(), (all) => all.some(matches), `a modal titled ${String(title)}`, timeoutMs);
		const hit = modals.find(matches);
		if (hit === undefined) throw new Error(`modal ${String(title)} vanished`);
		return hit;
	}

	/**
	 * Waits for a SuggestModal by its input placeholder: Obsidian 1.15 renders
	 * it as a bare `.prompt` without the title `setTitle` gave it.
	 */
	async untilPrompt(placeholder: string, timeoutMs = UI_TIMEOUT_MS): Promise<ModalState> {
		const matches = (m: ModalState) => m.kind === "prompt" && m.placeholder === placeholder;
		const modals = await this.until(() => this.modals(), (all) => all.some(matches), `a prompt with the placeholder ${JSON.stringify(placeholder)}`, timeoutMs);
		const hit = modals.find(matches);
		if (hit === undefined) throw new Error(`prompt ${JSON.stringify(placeholder)} vanished`);
		return hit;
	}

	untilForm(accept: (form: FormState) => boolean, what: string, timeoutMs = UI_TIMEOUT_MS): Promise<FormState> {
		return this.until(() => this.form(), (f) => f.open && accept(f), what, timeoutMs);
	}

	async click(scope: Scope, label: string): Promise<void> {
		const result = await this.eval<ClickResult>(clickButtonSnippet(scope, label));
		if (!result.clicked) throw new Error(`No visible button "${label}" in ${typeof scope === "string" ? scope : scope.selector}; buttons there: ${result.labels.join(" | ") || "(none)"}`);
	}

	/** Waits for the button, then clicks it (buttons appear after a step or refresh). */
	async clickWhenShown(scope: Scope, label: string, timeoutMs = UI_TIMEOUT_MS): Promise<void> {
		await this.until(() => this.eval<ClickResult>(clickButtonSnippet(scope, label)), (r) => r.clicked, `button "${label}" to click`, timeoutMs);
	}

	async setField(fieldId: string, value: string | boolean, index = 0): Promise<void> {
		const result = await this.eval<SetFieldResult>(setFieldSnippet(fieldId, value, index));
		if (!result.ok) throw new Error(`Could not set form field ${fieldId}: ${result.how}`);
	}

	async setCheck(label: string, checked: boolean): Promise<void> {
		const result = await this.eval<SetFieldResult>(setLabeledCheckSnippet(label, checked));
		if (!result.ok) throw new Error(`Could not set "${label}": ${result.how}`);
	}

	/**
	 * Closes every modal and prompt, every Manabi form, the settings and every
	 * notice: close buttons first, then Escape on the top dialog (focused, in
	 * whichever window it is), then a click on the backdrops. Throws naming
	 * what is still open, so a leaked dialog fails once instead of covering
	 * every later step.
	 */
	async closeAll(): Promise<void> {
		await this.eval(`(() => {
			for (const d of ${DOCUMENTS}) d.querySelectorAll(".modal-container .modal-close-button, .suggestion-container").forEach((b) => (b.classList.contains("suggestion-container") ? b.remove() : b.click()));
			for (const leaf of app.workspace.getLeavesOfType("manabi-form")) leaf.detach();
			document.querySelectorAll(".notice").forEach((n) => n.remove());
			return true;
		})()`);
		await this.closeSettings();
		for (let i = 0; i < 3 && (await this.openContainers()).length > 0; i++) await this.escapeTopDialog();
		if ((await this.openContainers()).length > 0) {
			await this.eval<number>(clickBackdropsSnippet());
			await this.until(() => this.openContainers(), (left) => left.length === 0, "dialogs to close after a backdrop click", CLOSE_STEP_MS).catch(() => undefined);
		}
		const left = await this.openContainers();
		if (left.length > 0) throw new Error(`closeAll: still open after close buttons, Escape and a backdrop click: ${left.join("; ")}`);
	}

	/** Every `.modal-container` in any window, described. */
	openContainers(): Promise<string[]> {
		return this.eval<string[]>(openContainersSnippet(), PROBE_TIMEOUT_MS);
	}

	/** Escape to the top dialog (a CDP key in the main window; the snippet dispatches it in another), then a short wait for it to go. */
	private async escapeTopDialog(): Promise<void> {
		const before = (await this.openContainers()).length;
		const target = await this.eval<EscapeTarget>(focusTopDialogSnippet(), PROBE_TIMEOUT_MS);
		if (!target.found) return;
		if (target.main) await this.cdp.pressKey(ESCAPE);
		await this.until(() => this.openContainers(), (left) => left.length < before, "the top dialog to close on Escape", CLOSE_STEP_MS).catch(() => undefined);
	}

	// ── Notes ──────────────────────────────────────────────────────────

	/** Opens a note in the active main leaf (or a new tab) in Live Preview, source mode or Reading view. */
	async open(notePath: string, mode: NoteMode = "live", newTab = false): Promise<void> {
		const opened = await this.eval<string>(`(async () => {
			const file = app.vault.getFileByPath(${lit(notePath)});
			if (!file) return "missing";
			const leaf = app.workspace.getLeaf(${lit(newTab ? "tab" : false)});
			await leaf.openFile(file, { active: true, state: ${lit(MODE_STATE[mode])} });
			app.workspace.setActiveLeaf(leaf, { focus: true });
			window.__mnbOpenedLeaf = leaf;
			return "ok";
		})()`);
		if (opened !== "ok") throw new Error(`Cannot open ${notePath}: not in the vault`);
		const want = mode === "preview" ? "preview" : "source";
		// The leaf it was opened in, not activeLeaf: a form tab or sidebar may hold the focus meanwhile.
		await this.until(
			() => this.eval<{ file: string | null; mode: string | null; type: string | null }>(`(() => { const v = window.__mnbOpenedLeaf?.view; return { file: v?.file?.path ?? null, mode: v?.getMode?.() ?? null, type: v?.getViewType?.() ?? null }; })()`, PROBE_TIMEOUT_MS),
			(v) => v.file === notePath && v.mode === want,
			`${notePath} open in ${mode}`,
		);
	}

	/** The active view's file path, or null. */
	activeFile(): Promise<string | null> {
		return this.eval<string | null>(`app.workspace.activeLeaf?.view?.file?.path ?? null`);
	}

	// ── Disk ───────────────────────────────────────────────────────────

	diskPath(rel: string): string {
		return path.join(this.vaultPath, ...rel.split("/"));
	}

	readDisk(rel: string): Promise<string> {
		return readFile(this.diskPath(rel), "utf8");
	}

	/** Writes a file behind Obsidian's back (external edit); Obsidian sees it through its file watcher. */
	async writeDisk(rel: string, content: string): Promise<void> {
		await mkdir(path.dirname(this.diskPath(rel)), { recursive: true });
		await writeFile(this.diskPath(rel), content);
	}

	/**
	 * Creates or replaces a note through the vault API (folders created as
	 * needed); returns the previous text, or null when it was new.
	 */
	vaultPut(rel: string, text: string): Promise<string | null> {
		return this.eval<string | null>(`(async () => {
			const path = ${lit(rel)};
			const existing = app.vault.getFileByPath(path);
			if (existing) { const before = await app.vault.read(existing); await app.vault.modify(existing, ${lit(text)}); return before; }
			const folder = path.split("/").slice(0, -1).join("/");
			if (folder !== "" && !app.vault.getFolderByPath(folder)) await app.vault.createFolder(folder);
			await app.vault.create(path, ${lit(text)});
			return null;
		})()`);
	}

	/** Deletes a note through the vault API; nothing when it does not exist. */
	async vaultRemove(rel: string): Promise<void> {
		await this.eval(`(async () => { const f = app.vault.getFileByPath(${lit(rel)}); if (f) await app.vault.delete(f); return true; })()`);
	}

	/** Puts `text` at `rel` and registers the undo first: the previous text back, or the note removed. */
	async vaultSwap(rel: string, text: string): Promise<void> {
		const before = await this.eval<string | null>(`(async () => { const f = app.vault.getFileByPath(${lit(rel)}); return f ? await app.vault.read(f) : null; })()`);
		this.onCleanup(async () => {
			if (before === null) await this.vaultRemove(rel);
			else await this.vaultPut(rel, before);
		});
		await this.vaultPut(rel, text);
	}

	/** Runs `body` with `p` = the Manabi plugin, then saves its settings (as the settings tab does). */
	async withPlugin(body: string): Promise<void> {
		await this.eval(`(async () => { const p = app.plugins.plugins.manabi; ${body}; await p.saveSettings(); return true; })()`);
	}

	/** Waits until `rel` exists on disk and returns its text. */
	untilDisk(rel: string, timeoutMs = UI_TIMEOUT_MS): Promise<string> {
		return this.until(() => this.readDisk(rel), (t) => typeof t === "string", `${rel} on disk`, timeoutMs);
	}

	// ── Input ──────────────────────────────────────────────────────────

	async mouse(type: MouseType, x: number, y: number, modifiers = 0, button: MouseButton = "left"): Promise<void> {
		await this.cdp.send("Input.dispatchMouseEvent", mouseEventParams(type, x, y, modifiers, button));
	}

	/** Centre of the `index`-th visible match of `selector`; fails with the selector when none. */
	async centerOf(selector: string, index = 0): Promise<{ x: number; y: number }> {
		const point = await this.eval<{ x: number; y: number } | null>(centerOfSnippet(selector, index));
		if (point === null) throw new Error(`No visible element ${selector} (#${index}) to point at`);
		return point;
	}

	async hover(selector: string, modifiers = 0, index = 0): Promise<void> {
		const { x, y } = await this.centerOf(selector, index);
		await this.mouse("mouseMoved", x - 30, y, modifiers);
		await this.mouse("mouseMoved", x, y, modifiers);
	}

	/** Moves to the centre of the match and presses and releases `button` there (right: Chromium fires `contextmenu`; middle: `auxclick`). */
	async clickAt(selector: string, modifiers = 0, index = 0, button: MouseButton = "left"): Promise<void> {
		const { x, y } = await this.centerOf(selector, index);
		await this.mouse("mouseMoved", x, y, modifiers);
		await this.mouse("mousePressed", x, y, modifiers, button);
		await this.mouse("mouseReleased", x, y, modifiers, button);
	}

	/** Moves the pointer to a point without leaving through another element first (into a popover, onto a strip entry). */
	async moveTo(point: { x: number; y: number }, modifiers = 0): Promise<void> {
		await this.mouse("mouseMoved", point.x, point.y, modifiers);
	}

	/** Moves the mouse to a corner, so hover popovers close. */
	async mouseAway(): Promise<void> {
		await this.mouse("mouseMoved", 2, 2);
	}
}

// ── Mobile layout ──────────────────────────────────────────────────────

/** Phone viewport for the emulated mobile layout (a current iPhone). */
export const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } as const;

/** Switches Obsidian to its mobile layout on a phone-sized viewport and waits until Manabi is back after the reload. */
export async function emulatePhone(ui: Driver): Promise<void> {
	await ui.cdp.send("Emulation.setDeviceMetricsOverride", PHONE);
	// Deferred, so the evaluation returns before the window reloads.
	await ui.eval(`(() => { setTimeout(() => app.emulateMobile(true), 50); return true; })()`, 5_000).catch(() => undefined);
	// After the reload: the mobile body class, the layout and Manabi with its index (app.isMobile is not a public flag).
	await ui.untilTrue(
		`typeof app !== "undefined" && document.body.classList.contains("is-mobile") && app.workspace.layoutReady && app.plugins.plugins.manabi?.services?.index?.state === "ready"`,
		"the mobile layout with Manabi loaded and indexed",
		45_000,
	);
	console.log(`[live] after emulateMobile: ${show(await ui.diagnose())}`);
}

/**
 * Sizes Obsidian's real window after launch (plan T7.3), so the visible
 * window matches the desktop captures (`MANABI_LIVE_WINDOW`, default
 * 1920 × 1200), and puts it at the top left of the screen's work area so
 * growing it does not push it off the screen. Three ways, tried in order
 * until the page reports the size: Electron's `BrowserWindow.setBounds`
 * through `@electron/remote` (works on Obsidian 1.15 / Electron 43), CDP
 * `Browser.setWindowBounds` (not available there), `window.moveTo` +
 * `resizeTo`. The outer window never exceeds the work area. The captures
 * use a device-metrics override of the same size, so a window the screen
 * clamps does not change them.
 */

import type { CdpClient } from "./cdp";
import type { WindowSize } from "./config";
import { lit } from "./page";

export interface ResizeWay {
	name: string;
	run(): Promise<void>;
}

export interface Bounds {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** A title bar's worth of height may go to the frame or the menu bar. */
const FRAME_SLACK_PX = 40;

/** True when the page's inner size is the wanted one (the height short by a title bar at most). */
export function innerMatches(inner: WindowSize, want: WindowSize): boolean {
	return inner.width === want.width && inner.height <= want.height && inner.height >= want.height - FRAME_SLACK_PX;
}

const nonNegative = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

/**
 * Outer bounds for a window whose content should be `want`: the frame
 * added, at the work area's top left, no larger than the work area; at
 * 0,0 unclamped when the screen is unknown.
 */
export function placeWindow({ want, frame, workArea }: { want: WindowSize; frame: WindowSize; workArea: Bounds | null }): Bounds {
	const width = want.width + nonNegative(frame.width);
	const height = want.height + nonNegative(frame.height);
	if (workArea === null) return { x: 0, y: 0, width, height };
	return { x: workArea.x, y: workArea.y, width: Math.min(width, workArea.width), height: Math.min(height, workArea.height) };
}

const sizeText = (s: WindowSize): string => `${s.width}x${s.height}`;

/**
 * Runs the ways in order until `measure` matches `want`: always at least
 * the first, since it also places the window. When a way fails on a window
 * whose size already matches, it stops there (the size is fine, only the
 * placement failed) instead of resizing a good window. Returns the way that
 * worked (null when none did), the final inner size and what each failed
 * attempt saw.
 */
export async function firstWorkingResize(ways: readonly ResizeWay[], measure: () => Promise<WindowSize>, want: WindowSize): Promise<{ via: string | null; inner: WindowSize; tried: string[] }> {
	const tried: string[] = [];
	let inner = await measure();
	for (const way of ways) {
		try {
			await way.run();
			inner = await measure();
			if (innerMatches(inner, want)) return { via: way.name, inner, tried };
			tried.push(`${way.name}: size stayed ${sizeText(inner)}`);
		} catch (e) {
			const why = `${way.name}: ${e instanceof Error ? e.message : String(e)}`;
			inner = await measure();
			if (innerMatches(inner, want)) return { via: `size ok, placement failed (${why})`, inner, tried };
			tried.push(why);
		}
	}
	return { via: null, inner, tried };
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 300));
const CALL = { timeoutMs: 5_000 };

/** Leaves fullscreen and maximized, so the bounds can be set. */
const ELECTRON_NORMAL = `(() => {
	const remote = window.require("@electron/remote");
	const w = remote.getCurrentWindow();
	if (w.isFullScreen()) w.setFullScreen(false);
	if (w.isMaximized()) w.unmaximize();
	return true;
})()`;

/** The Electron window's frame (outer minus content) and its screen's work area, read after leaving fullscreen / maximized settled. */
const ELECTRON_BOUNDS = `(() => {
	const remote = window.require("@electron/remote");
	const w = remote.getCurrentWindow();
	const outer = w.getBounds();
	const content = w.getContentBounds();
	let workArea = null;
	try { workArea = remote.screen.getDisplayMatching(outer).workArea; } catch (e) { workArea = null; }
	return { frame: { width: outer.width - content.width, height: outer.height - content.height }, workArea };
})()`;

/** The three ways for the window behind `cdp`, the working one on 1.15 first. */
function resizeWays(cdp: CdpClient, want: WindowSize): ResizeWay[] {
	return [
		{
			name: "BrowserWindow.setBounds",
			run: async () => {
				await cdp.evaluate(ELECTRON_NORMAL, CALL);
				await settle();
				const state = await cdp.evaluate<{ frame: WindowSize; workArea: Bounds | null }>(ELECTRON_BOUNDS, CALL);
				const bounds = placeWindow({ want, ...state });
				await cdp.evaluate(`(() => { const w = window.require("@electron/remote").getCurrentWindow(); w.setBounds(${lit(bounds)}); return true; })()`, CALL);
				await settle();
			},
		},
		{
			name: "Browser.setWindowBounds",
			run: async () => {
				const { windowId } = await cdp.send<{ windowId: number }>("Browser.getWindowForTarget", {}, CALL);
				const area = await cdp.evaluate<Bounds>(`({ x: screen.availLeft || 0, y: screen.availTop || 0, width: screen.availWidth, height: screen.availHeight })`, CALL);
				await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } }, CALL);
				await cdp.send("Browser.setWindowBounds", { windowId, bounds: placeWindow({ want, frame: { width: 0, height: 0 }, workArea: area }) }, CALL);
				await settle();
			},
		},
		{
			name: "window.moveTo + resizeTo",
			run: async () => {
				await cdp.evaluate(`(() => { window.moveTo(screen.availLeft || 0, screen.availTop || 0); window.resizeTo(Math.min(${want.width}, screen.availWidth), Math.min(${want.height}, screen.availHeight)); return true; })()`, CALL);
				await settle();
			},
		},
	];
}

/** Sizes and places the window and logs how and where (or that it could not; the capture override still has the size). */
export async function sizeWindow(cdp: CdpClient, want: WindowSize): Promise<void> {
	const measure = () => cdp.evaluate<WindowSize>(`({ width: window.innerWidth, height: window.innerHeight })`, CALL);
	const result = await firstWorkingResize(resizeWays(cdp, want), measure, want);
	const outer = await cdp.evaluate<Bounds>(`({ x: window.screenX, y: window.screenY, width: window.outerWidth, height: window.outerHeight })`, CALL).catch(() => null);
	const where = outer === null ? "" : ` at ${outer.x},${outer.y} (outer ${sizeText(outer)})`;
	const tried = result.tried.length > 0 ? `; tried ${result.tried.join(" | ")}` : "";
	if (result.via === null) console.warn(`[live] window: could not size it to ${sizeText(want)}, it is ${sizeText(result.inner)}${where}${tried}`);
	else console.log(`[live] window ${sizeText(want)} via ${result.via} (inner ${sizeText(result.inner)})${where}${tried}`);
}

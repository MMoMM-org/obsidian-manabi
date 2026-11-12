/**
 * Sizes Obsidian's real window after launch (plan T7.3), so the visible
 * window matches the desktop captures (`MANABI_LIVE_WINDOW`, default
 * 1920 × 1200). Three ways, tried in order until the page reports the size:
 * CDP `Browser.setWindowBounds`, Electron's `BrowserWindow.setContentSize`
 * (through `@electron/remote`), `window.resizeTo`. The captures themselves
 * use a device-metrics override of the same size, so a window the screen
 * clamps does not change them.
 */

import type { CdpClient } from "./cdp";
import type { WindowSize } from "./config";

export interface ResizeWay {
	name: string;
	run(): Promise<void>;
}

/** A title bar's worth of height may go to the frame (CDP sizes the outer window). */
const FRAME_SLACK_PX = 40;

/** True when the page's inner size is the wanted one (the height short by a title bar at most). */
export function innerMatches(inner: WindowSize, want: WindowSize): boolean {
	return inner.width === want.width && inner.height <= want.height && inner.height >= want.height - FRAME_SLACK_PX;
}

const sizeText = (s: WindowSize): string => `${s.width}x${s.height}`;

/**
 * Runs the ways in order until `measure` matches `want`. Returns the way
 * that worked ("already" when nothing was needed, null when none did), the
 * final inner size and what each failed attempt saw.
 */
export async function firstWorkingResize(ways: readonly ResizeWay[], measure: () => Promise<WindowSize>, want: WindowSize): Promise<{ via: string | null; inner: WindowSize; tried: string[] }> {
	const tried: string[] = [];
	let inner = await measure();
	if (innerMatches(inner, want)) return { via: "already", inner, tried };
	for (const way of ways) {
		try {
			await way.run();
			inner = await measure();
			if (innerMatches(inner, want)) return { via: way.name, inner, tried };
			tried.push(`${way.name}: size stayed ${sizeText(inner)}`);
		} catch (e) {
			tried.push(`${way.name}: ${e instanceof Error ? e.message : String(e)}`);
		}
	}
	return { via: null, inner, tried };
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 300));

/** The three ways for the window behind `cdp`. */
function resizeWays(cdp: CdpClient, { width, height }: WindowSize): ResizeWay[] {
	return [
		{
			name: "Browser.setWindowBounds",
			run: async () => {
				const { windowId } = await cdp.send<{ windowId: number }>("Browser.getWindowForTarget", {}, { timeoutMs: 5_000 });
				await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } }, { timeoutMs: 5_000 });
				await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width, height } }, { timeoutMs: 5_000 });
				await settle();
			},
		},
		{
			name: "BrowserWindow.setContentSize",
			run: async () => {
				const done = await cdp.evaluate<string>(`(() => { const remote = window.require("@electron/remote"); const w = remote.getCurrentWindow(); if (w.isMaximized()) w.unmaximize(); if (w.isFullScreen()) w.setFullScreen(false); w.setContentSize(${width}, ${height}); return "ok"; })()`, { timeoutMs: 5_000 });
				if (done !== "ok") throw new Error(String(done));
				await settle();
			},
		},
		{
			name: "window.resizeTo",
			run: async () => {
				await cdp.evaluate(`window.resizeTo(${width}, ${height}); true`, { timeoutMs: 5_000 });
				await settle();
			},
		},
	];
}

/** Sizes the window and logs how (or that it could not; the capture override still has the size). */
export async function sizeWindow(cdp: CdpClient, want: WindowSize): Promise<void> {
	const measure = () => cdp.evaluate<WindowSize>(`({ width: window.innerWidth, height: window.innerHeight })`, { timeoutMs: 5_000 });
	const result = await firstWorkingResize(resizeWays(cdp, want), measure, want);
	const tried = result.tried.length > 0 ? `; tried ${result.tried.join(" | ")}` : "";
	if (result.via === null) console.warn(`[live] window: could not size it to ${sizeText(want)}, it is ${sizeText(result.inner)}${tried}`);
	else console.log(`[live] window ${sizeText(want)} via ${result.via} (inner ${sizeText(result.inner)})${tried}`);
}

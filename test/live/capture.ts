/**
 * Screenshots of the screenshot run (plan T7.3, ADR-15) from the window
 * that shows the state: on Obsidian 1.15 desktop the settings, and the
 * dialogs opened from them, live in a window of their own, which the main
 * window's CDP client does not capture. That window is marked in the page
 * (`CAPTURE_MARK` on its `<html>`) and found among the CDP page targets by
 * the mark. Before each shot the viewport grows to fit the state's
 * scrollers and the theme is checked in the captured window; after it the
 * image itself is checked (its mean brightness) and retaken when it shows
 * the other theme.
 */

import { CdpClient, connectWebSocket, listTargets, type CdpTarget, type CdpTransport, type ScreenshotClip } from "./cdp";
import type { Driver } from "./driver";
import type { Theme } from "./mockups";
import { CAPTURE_MARK, applyThemeSnippet, lit, markWindowSnippet, runningAnimationsSnippet, scrollOverflowSnippet, scrollScrollerSnippet, themeProbeSnippet, twoFramesSnippet, unmarkWindowSnippet, type MarkResult, type ScrollOverflow } from "./page";
import { decodePng, imageThemeMismatch, meanBrightness } from "./png";
import { THEME_WAIT, nextThemeStep, themeMismatch, type ThemeProbe, type ThemeWait } from "./theme";
import { fitViewportHeight, overflowOf, pickTileScroller, tileOffsets } from "./viewport";

const PROBE_MS = 3_000;
/** Longest wait for running animations (a settings sub-page sliding in) before measuring. */
const ANIMATIONS_MS = 2_000;
/** Settle time after a viewport resize, before measuring again. */
const FIT_SETTLE_MS = 250;

export interface DeviceMetrics {
	width: number;
	height: number;
	deviceScaleFactor: number;
	mobile: boolean;
}

/** Opens a CDP socket to a target's debugger URL. */
export type SocketFactory = (url: string, timeoutMs: number) => Promise<CdpTransport>;

/** Page targets that may hold an Obsidian window: debuggable and not DevTools itself. */
export function captureCandidates(targets: readonly CdpTarget[]): CdpTarget[] {
	return targets.filter((t) => t.type === "page" && t.webSocketDebuggerUrl !== undefined && !t.url.startsWith("devtools://"));
}

/** A one-off token for a mark. */
export function markToken(): string {
	return `mnb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Connects to each candidate page and keeps the one whose `<html>` carries
 * `token`, closing the others; null when none does. `connect` is the socket
 * factory (a fake transport in the unit tests).
 */
export async function connectMarkedTarget(
	port: number,
	token: string,
	connect: SocketFactory = connectWebSocket,
): Promise<{ client: CdpClient; targets: CdpTarget[] } | { client: null; targets: CdpTarget[] }> {
	const targets = await listTargets(port);
	for (const target of captureCandidates(targets)) {
		const client = await connect(target.webSocketDebuggerUrl ?? "", PROBE_MS)
			.then((t) => new CdpClient(t, PROBE_MS))
			.catch(() => null);
		if (client === null) continue;
		const mark = await client.evaluate<string | null>(`document.documentElement.getAttribute(${lit(CAPTURE_MARK)})`).catch(() => null);
		if (mark === token) return { client, targets };
		client.close();
	}
	return { client: null, targets };
}

const describeTargets = (targets: readonly CdpTarget[]): string => targets.map((t) => `${t.type} "${t.title}" ${t.url}`).join("; ") || "(none)";

/** The window a capture is taken from: the main one, or the settings' own window over a second CDP client. */
export class CaptureWindow {
	private constructor(
		private readonly ui: Pick<Driver, "eval">,
		private readonly client: CdpClient,
		/** True when the client is ours (another window) and must be closed. */
		private readonly owned: boolean,
		readonly mark: MarkResult,
		/** The device's base metrics; the height grows in `fit` and is reset in `close`. */
		private readonly metrics: DeviceMetrics,
		private readonly maxHeight: number,
	) {}

	/**
	 * Marks and finds the window showing the state; fails clearly when it is
	 * another window that no CDP target holds. `maxHeight` caps `fit`;
	 * `connect` is the socket factory (a fake transport in the unit tests).
	 */
	static async open(ui: Pick<Driver, "eval" | "cdp" | "session">, metrics: DeviceMetrics, maxHeight: number, connect: SocketFactory = connectWebSocket): Promise<CaptureWindow> {
		const token = markToken();
		const mark = await ui.eval<MarkResult>(markWindowSnippet(token, "capture"), PROBE_MS);
		if (mark.where !== "other") {
			// Every capture starts at the base size, whatever an earlier one left.
			await ui.cdp.send("Emulation.setDeviceMetricsOverride", { ...metrics }, { timeoutMs: PROBE_MS });
			return new CaptureWindow(ui, ui.cdp, false, mark, metrics, maxHeight);
		}
		const found = await connectMarkedTarget(ui.session.port, token, connect);
		if (found.client === null) {
			await ui.eval(unmarkWindowSnippet(), PROBE_MS).catch(() => undefined);
			throw new Error(`The state is shown in another window ("${mark.title}"), but no CDP page target holds it; not capturing the main window instead. Targets: ${describeTargets(found.targets)}`);
		}
		try {
			await found.client.send("Emulation.setDeviceMetricsOverride", { ...metrics }, { timeoutMs: PROBE_MS });
		} catch (e) {
			found.client.close();
			await ui.eval(unmarkWindowSnippet(), PROBE_MS).catch(() => undefined);
			throw e;
		}
		return new CaptureWindow(ui, found.client, true, mark, metrics, maxHeight);
	}

	/**
	 * Grows the viewport so the content of the state's scrollers shows in
	 * full, up to the cap: measures, resizes, waits a painted frame, measures
	 * once more (the layout changes with the size, e.g. CodeMirror renders
	 * more lines) and stops when the content fits. Returns the final height
	 * and whether the cap cut it.
	 */
	async fit(): Promise<{ height: number; capped: boolean }> {
		await this.animationsDone();
		let fitted = { height: this.metrics.height, capped: false };
		for (let pass = 0; pass < 2; pass++) {
			const probe = await this.ui.eval<ScrollOverflow>(scrollOverflowSnippet(), PROBE_MS);
			const next = fitViewportHeight(probe.viewport, probe.scrollers.map((s) => overflowOf(s)), { base: this.metrics.height, cap: this.maxHeight });
			if (next.height === probe.viewport) return next;
			await this.resize(next.height);
			await this.frames();
			await sleep(FIT_SETTLE_MS);
			fitted = next;
		}
		return fitted;
	}

	/**
	 * After `fit`: the scroller whose content still does not show, with the
	 * scroll positions of the tiles that show all of it and the other
	 * scrollers still cut off (not tiled; for the log); null when all shows.
	 * Throws when content is cut off and nothing there scrolls.
	 */
	async tilePlan(): Promise<{ index: number; el: string; offsets: number[]; others: string[] } | null> {
		const probe = await this.ui.eval<ScrollOverflow>(scrollOverflowSnippet(), PROBE_MS);
		const pick = pickTileScroller(probe.scrollers);
		if (pick === null) return null;
		const { scroller, others } = pick;
		return { index: scroller.index, el: scroller.el, offsets: tileOffsets(scroller), others: others.map((o) => o.el) };
	}

	/** Scrolls the measured scroller `index` to `top` and waits a painted frame; throws when it is gone. */
	async scrollTo(index: number, top: number): Promise<void> {
		const at = await this.ui.eval<number | null>(scrollScrollerSnippet(index, top), PROBE_MS);
		if (at === null) throw new Error(`The scroller to capture in tiles (#${index}) is gone`);
		await this.frames();
	}

	/** Waits (at most ANIMATIONS_MS) until no finite animation runs in the captured window, e.g. a settings sub-page sliding in. */
	private async animationsDone(): Promise<void> {
		const deadline = Date.now() + ANIMATIONS_MS;
		while ((await this.ui.eval<number>(runningAnimationsSnippet(), PROBE_MS).catch(() => 0)) > 0 && Date.now() < deadline) await sleep(100);
	}

	/** Two animation frames of the captured window (a frame painted after the last change). */
	async frames(): Promise<void> {
		await this.ui.eval<boolean>(twoFramesSnippet(), PROBE_MS);
	}

	screenshot(): Promise<Buffer> {
		return this.client.screenshot();
	}

	/** PNG of this window over its own client (the settings window: the second client), clipped to `clip` when given. */
	shoot(clip?: ScreenshotClip): Promise<Buffer> {
		return this.client.screenshot(clip === undefined ? {} : { clip });
	}

	/** Sets the window's height (a taller docs shot); `close` returns to the base size. */
	async setHeight(height: number): Promise<void> {
		await this.resize(height);
		await this.frames();
	}

	/** Back to the base size, our client closed, the mark removed. */
	async close(): Promise<void> {
		await this.resize(this.metrics.height).catch(() => undefined);
		if (this.owned) this.client.close();
		await this.ui.eval(unmarkWindowSnippet(), PROBE_MS).catch(() => undefined);
	}

	private async resize(height: number): Promise<void> {
		await this.client.send("Emulation.setDeviceMetricsOverride", { ...this.metrics, height }, { timeoutMs: PROBE_MS });
	}
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Switches every window to `theme` and waits until the marked window
 * shows it by body class and background, stable over two probes; re-applies
 * once if it flips back (a late `changeTheme` of the previous switch).
 * The 3 s budget is checked after each probe, so the wait can overrun it by
 * one probe and interval. Returns the API used; throws with the last probe
 * when it never settles.
 */
export async function ensureTheme(ui: Driver, theme: Theme): Promise<string> {
	const via = await ui.eval<string>(applyThemeSnippet(theme), PROBE_MS);
	const started = Date.now();
	let state: ThemeWait = { streak: 0, matchedOnce: false, reapplied: false };
	for (;;) {
		const probe = await ui.eval<ThemeProbe>(themeProbeSnippet(), PROBE_MS);
		const mismatch = themeMismatch(probe, theme);
		const step = nextThemeStep(state, mismatch === null, Date.now() - started);
		state = step.state;
		if (step.action === "done") return via;
		if (step.action === "fail") throw new Error(`The window did not settle on the ${theme} theme within ${THEME_WAIT.timeoutMs} ms (${mismatch ?? "it flipped between probes"}); not writing a wrong image. Last probe: ${JSON.stringify(probe)}`);
		if (step.action === "reapply") await ui.eval(applyThemeSnippet(theme), PROBE_MS);
		await sleep(THEME_WAIT.intervalMs);
	}
}

/** Tries per capture before a wrong-theme image fails it. */
export const SHOT_ATTEMPTS = 3;

export interface ShotSteps {
	/** Brings the window to the theme and a painted frame (every attempt). */
	prepare(): Promise<void>;
	take(): Promise<Buffer>;
	/** Before a retake: let a late frame land. */
	retry(): Promise<void>;
}

/**
 * Takes a screenshot whose pixels show `theme` (mean brightness, see
 * png.ts): prepare, take, check; on a wrong image wait, prepare and retake,
 * up to {@link SHOT_ATTEMPTS} times, then fail with the measured value.
 */
export async function verifiedShot(theme: Theme, steps: ShotSteps, attempts = SHOT_ATTEMPTS): Promise<{ png: Buffer; brightness: number; attempt: number }> {
	let last = "";
	for (let attempt = 1; attempt <= attempts; attempt++) {
		if (attempt > 1) await steps.retry();
		await steps.prepare();
		const png = await steps.take();
		const brightness = meanBrightness(decodePng(png));
		const mismatch = imageThemeMismatch(brightness, theme);
		if (mismatch === null) return { png, brightness, attempt };
		last = mismatch;
	}
	throw new Error(`The ${theme} capture stayed wrong after ${attempts} attempts: ${last}; not writing it`);
}

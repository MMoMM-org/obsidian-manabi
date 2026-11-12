/**
 * Screenshots of the screenshot run (plan T7.3, ADR-15) from the window
 * that shows the state: on Obsidian 1.15 desktop the settings, and the
 * dialogs opened from them, live in a window of their own, which the main
 * window's CDP client does not capture. That window is marked in the page
 * (`CAPTURE_MARK` on its `<html>`) and found among the CDP page targets by
 * the mark. The theme is checked in the captured window before each shot.
 */

import { CdpClient, connectWebSocket, listTargets, type CdpTarget, type CdpTransport } from "./cdp";
import type { Driver } from "./driver";
import type { Theme } from "./mockups";
import { CAPTURE_MARK, applyThemeSnippet, lit, markWindowSnippet, themeProbeSnippet, unmarkWindowSnippet, type MarkResult } from "./page";
import { THEME_WAIT, nextThemeStep, themeMismatch, type ThemeProbe, type ThemeWait } from "./theme";

const PROBE_MS = 3_000;

export interface DeviceMetrics {
	width: number;
	height: number;
	deviceScaleFactor: number;
	mobile: boolean;
}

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
	connect: (url: string, timeoutMs: number) => Promise<CdpTransport> = connectWebSocket,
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
		private readonly ui: Driver,
		private readonly client: CdpClient,
		/** True when the client is ours (another window) and must be closed. */
		private readonly owned: boolean,
		readonly mark: MarkResult,
	) {}

	/** Marks and finds the window showing the state; fails clearly when it is another window that no CDP target holds. */
	static async open(ui: Driver, metrics: DeviceMetrics): Promise<CaptureWindow> {
		const token = markToken();
		const mark = await ui.eval<MarkResult>(markWindowSnippet(token, "capture"), PROBE_MS);
		if (mark.where !== "other") return new CaptureWindow(ui, ui.cdp, false, mark);
		const found = await connectMarkedTarget(ui.session.port, token);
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
		return new CaptureWindow(ui, found.client, true, mark);
	}

	screenshot(): Promise<Buffer> {
		return this.client.screenshot();
	}

	async close(): Promise<void> {
		if (this.owned) this.client.close();
		await this.ui.eval(unmarkWindowSnippet(), PROBE_MS).catch(() => undefined);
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

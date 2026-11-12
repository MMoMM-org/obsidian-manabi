/**
 * Last-resort cleanup of the live harness (SDD ADR-14, plan T7.2): when the
 * test worker exits or gets SIGINT/SIGTERM (Ctrl-C) while an Obsidian launch
 * is open, kill that Obsidian and synchronously remove its temp profile and
 * owned vault, then re-raise the signal. Handlers exist only while at least
 * one launch is registered, so they do not pile up across tests.
 */

const SIGNALS = ["SIGINT", "SIGTERM"] as const;
type Signal = (typeof SIGNALS)[number];

/** The parts of `process` used here; injectable for unit tests. */
export interface ProcessLike {
	pid: number;
	on(event: string, listener: (...args: unknown[]) => void): unknown;
	off(event: string, listener: (...args: unknown[]) => void): unknown;
	kill(pid: number, signal?: string): unknown;
}

export interface EmergencyEntry {
	/** Kills the Obsidian process (synchronously, e.g. SIGKILL). */
	kill(): void;
	/** Directories this launch owns: only these are removed. */
	dirs: string[];
}

export interface EmergencyCleanup {
	/** Registers a launch; the returned function unregisters it (call it from close()). */
	register(entry: EmergencyEntry): () => void;
	/** Number of installed listeners (exit + signals); 0 when nothing is registered. */
	listenerCount(): number;
}

export function createEmergencyCleanup(proc: ProcessLike, removeDirSync: (dir: string) => void): EmergencyCleanup {
	const entries = new Set<EmergencyEntry>();
	let installed = false;

	const cleanAll = () => {
		for (const entry of entries) {
			try {
				entry.kill();
			} catch {
				// already gone
			}
			for (const dir of entry.dirs) {
				try {
					removeDirSync(dir);
				} catch {
					// best effort while the process is going down
				}
			}
		}
		entries.clear();
	};

	const onExit = () => {
		cleanAll();
		uninstall();
	};
	const onSignal = (signal: unknown) => {
		cleanAll();
		uninstall();
		proc.kill(proc.pid, String(signal as Signal));
	};

	function install(): void {
		if (installed) return;
		installed = true;
		proc.on("exit", onExit);
		for (const signal of SIGNALS) proc.on(signal, onSignal);
	}

	function uninstall(): void {
		if (!installed) return;
		installed = false;
		proc.off("exit", onExit);
		for (const signal of SIGNALS) proc.off(signal, onSignal);
	}

	return {
		register(entry) {
			entries.add(entry);
			install();
			return () => {
				entries.delete(entry);
				if (entries.size === 0) uninstall();
			};
		},
		listenerCount: () => (installed ? 1 + SIGNALS.length : 0),
	};
}

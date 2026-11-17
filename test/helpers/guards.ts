/**
 * Test guards that fail a test even when production code swallows the error.
 *
 * The mock records violations here (network access, listener exceptions,
 * forbidden integration calls); `test/setup/guards.ts` fails the running test
 * in `afterEach` when any are left. Tests that provoke a violation on purpose
 * consume it with `takeGuardViolations()`.
 */

export type GuardKind = "network" | "listener-error" | "translate-detect";

export interface GuardViolation {
	kind: GuardKind;
	detail: string;
	error?: unknown;
}

const violations: GuardViolation[] = [];

export function recordViolation(violation: GuardViolation): void {
	violations.push(violation);
}

/** Returns and clears the recorded violations. */
export function takeGuardViolations(): GuardViolation[] {
	return violations.splice(0, violations.length);
}

export function assertNoGuardViolations(): void {
	const left = takeGuardViolations();
	if (left.length === 0) return;
	const lines = left.map((v) => `- [${v.kind}] ${v.detail}`).join("\n");
	throw new Error(`Test guard violations:\n${lines}`);
}

/** Records a network attempt and returns the error the caller should see. */
export function networkViolation(api: string, target: string): Error {
	const detail = `${api}(${target})`;
	recordViolation({ kind: "network", detail });
	return new Error(`Network access is forbidden in tests (AC-8.4): ${detail}`);
}

function describeTarget(input: unknown): string {
	if (typeof input === "string") return input;
	if (input instanceof URL) return input.href;
	if (typeof input === "object" && input !== null && "url" in input) return String((input as { url: unknown }).url);
	return String(input);
}

/** Backs AC-8.4 (zero network): replaces global network entry points with recording, failing stubs. */
export function installNetworkGuard(): void {
	const target = globalThis as Record<string, unknown>;
	target["fetch"] = (input: unknown) => Promise.reject(networkViolation("fetch", describeTarget(input)));
	for (const name of ["XMLHttpRequest", "WebSocket", "EventSource"]) {
		if (!(name in target)) continue;
		target[name] = class {
			constructor(url?: unknown) {
				throw networkViolation(name, describeTarget(url));
			}
		};
	}
}

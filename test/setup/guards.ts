/**
 * Setup for every test project: zero-network guard (AC-8.4) and failing the
 * test on any recorded guard violation.
 */

import { afterEach } from "vitest";
import { assertNoGuardViolations, installNetworkGuard } from "../helpers/guards";

installNetworkGuard();

afterEach(() => {
	assertNoGuardViolations();
});

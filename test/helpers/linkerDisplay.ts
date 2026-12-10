/**
 * A full `LinkerDisplay` for tests that only care about numbered targets:
 * word type colours as a fresh install has them (spec 006).
 */

import { defaultData } from "../../src/core/settings";
import type { LinkerDisplay } from "../../src/services/Linker";

export function linkerDisplay(numberedTargets = false): LinkerDisplay {
	return { numberedTargets, wordTypes: defaultData().settings.linker.wordTypes };
}

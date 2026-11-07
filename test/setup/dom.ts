/**
 * Setup for jsdom projects: installs Obsidian's global DOM helpers
 * (`createEl`, `setText`, …, `activeDocument`) and resets writable mock state
 * (Platform, normalizePath NFC switch, Notice log) after each test.
 */

import { afterEach } from "vitest";
import { installDomHelpers, resetMockState } from "../__mocks__/obsidian";

installDomHelpers();

afterEach(() => {
	resetMockState();
	// Files may opt into the node environment via a @vitest-environment docblock.
	if (typeof document !== "undefined") document.body.replaceChildren();
});

import { detectPlatform, formatForDisplay } from "@tanstack/react-hotkeys";
import type { RegisterableHotkey } from "@tanstack/react-hotkeys";

/**
 * Spoken UI label: modifier names as words so assistive tech says “command B”, not glyphs.
 */
export const hotkeyAriaLabel = (binding: RegisterableHotkey): string =>
  formatForDisplay(binding, {
    platform: detectPlatform(),
    useSymbols: false,
  });

/**
 * Tokenized labels for composing individual {@link Kbd} keys; a sequence gives every step's keys in order.
 */
export const hotkeyChordSegments = (binding: RegisterableHotkey): string[] =>
  [formatForDisplay(binding, { parts: true })].flat().flat();

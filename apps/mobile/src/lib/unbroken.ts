const NON_BREAKING_SPACE = "\u{A0}";

/** Keeps a short phrase such as "Next Oct 11" on one line, so text wraps before or after it. */
export const unbroken = (phrase: string): string =>
  phrase.replaceAll(" ", NON_BREAKING_SPACE);

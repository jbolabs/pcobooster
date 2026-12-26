/**
 * Text as a search compares it: "Señor" finds "senor", "What's" finds "whats", and names in any
 * alphabet keep their letters.
 */
export const normalizeSearchText = (value: string): string =>
  value
    .normalize("NFKD")
    .replaceAll(/[\p{M}'\u2018\u2019]/gu, "")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * Whether a list's filter keeps something with these words: they contain what was typed, or
 * each typed word starts one of them, so "west rowan" finds Rowan West. An empty search keeps
 * everything.
 */
export const matchesSearchText = (
  search: string,
  ...texts: readonly string[]
): boolean => {
  const typed = normalizeSearchText(search);
  const text = normalizeSearchText(texts.join(" "));
  const words = text.split(" ");
  return (
    text.includes(typed) ||
    typed
      .split(" ")
      .every((part) => words.some((word) => word.startsWith(part)))
  );
};

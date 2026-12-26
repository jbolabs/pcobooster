const names = new Intl.ListFormat("en", { type: "conjunction" });

/** "Band, Kids, and Vocals". */
export const listNames = (list: readonly string[]): string =>
  names.format(list);

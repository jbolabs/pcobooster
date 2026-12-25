/** The Songs page's views: the library, or the sets planned and played lately. */
export type SongsView = "library" | "sets";

export const parseSongsView = (value: string | undefined): SongsView =>
  value === "sets" ? "sets" : "library";

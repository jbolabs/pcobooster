/** The Songs page's views: the library, the sets around today, or how often songs come around. */
export type SongsView = "library" | "sets" | "rotation";

export const parseSongsView = (value: string | undefined): SongsView =>
  value === "sets" || value === "rotation" ? value : "library";

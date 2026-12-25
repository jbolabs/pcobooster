/** The Weeks page's rows: a team's positions, or its people. */
export type WeeksView = "positions" | "people";

export const parseWeeksView = (value: string | undefined): WeeksView =>
  value === "people" ? value : "positions";

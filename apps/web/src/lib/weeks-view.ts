/** The rows beside the weeks: a team's positions, or its people. */
export type WeeksGridView = "positions" | "people";

/** What the Weeks page shows: the weeks side by side, or only who hasn't answered in them. */
export type WeeksView = WeeksGridView | "unanswered";

export const parseWeeksView = (value: string | undefined): WeeksView =>
  value === "people" || value === "unanswered" ? value : "positions";

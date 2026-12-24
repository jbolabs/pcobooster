export type TeamRosterLayout = "row" | "stack";

export const teamRosterLayoutClassNames = {
  /** A sideways row of tall columns is hard to use on a phone, so phones stack them. */
  row: "flex flex-col gap-3 pt-1 md:flex-row md:items-start md:*:w-80 md:*:shrink-0",
  stack: "flex flex-col gap-3",
} satisfies Record<TeamRosterLayout, string>;

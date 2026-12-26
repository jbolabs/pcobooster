import type { PaperCell, PaperTeam } from "@/lib/schedule/weeks-paper";
import type { WeeksGridView } from "@/lib/weeks-view";

const entryTexts = ({ entries }: PaperCell): string[] =>
  entries.map(({ text, confirmed }) => (confirmed ? text : `${text}?`));

const cellText = (cell: PaperCell): string => {
  const { open } = cell;
  return [
    ...entryTexts(cell),
    ...(open === 0 ? [] : [open === 1 ? "open" : `${open} open`]),
  ].join(", ");
};

/** What a team's rows say about one week: "Keys: Eden Brooks?, 2 open". */
const weekLines = ({ rows }: PaperTeam, week: number): string[] =>
  rows.flatMap(({ label, cells }) => {
    const cell = cells[week];
    const text = cell === undefined ? "" : cellText(cell);
    return text === "" ? [] : [`${label}: ${text}`];
  });

/** One line for each person: "Eden Brooks: Sun, Jan 3 (Keys?), Sun, Jan 10 (Keys)". */
const personLines = (
  { rows }: PaperTeam,
  dateLabels: readonly string[]
): string[] =>
  rows.map(
    ({ label, cells }) =>
      `${label}: ${cells
        .flatMap((cell, week) => {
          // A position on another team has a comma in it already.
          const text = entryTexts(cell).join(" and ");
          return text === "" ? [] : [`${dateLabels[week] ?? ""} (${text})`];
        })
        .join(", ")}`
  );

/**
 * The coming weeks as a message for a group chat, holding what the printed page holds: a list
 * for each date, or a line for each person. A question mark follows whatever isn't confirmed.
 */
export const weeksText = (
  view: WeeksGridView,
  teams: readonly PaperTeam[],
  dateLabels: readonly string[]
): string => {
  const [first] = teams;
  let blocks: string[][];
  if (view === "people") {
    blocks = teams.map((team) => [team.name, ...personLines(team, dateLabels)]);
  } else if (first !== undefined && teams.length === 1) {
    blocks = [
      [first.name],
      ...dateLabels.flatMap((dateLabel, week) => {
        const lines = weekLines(first, week);
        return lines.length === 0 ? [] : [[dateLabel, ...lines]];
      }),
    ];
  } else {
    blocks = dateLabels.flatMap((dateLabel, week) => {
      const listed = teams.flatMap((team) => {
        const lines = weekLines(team, week);
        return lines.length === 0 ? [] : [[team.name, ...lines]];
      });
      return listed.length === 0 ? [] : [[dateLabel], ...listed];
    });
  }
  return blocks.map((lines) => lines.join("\n")).join("\n\n");
};

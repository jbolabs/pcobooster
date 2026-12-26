import { openSlotCount } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { buildWeeksGrid } from "@pcobooster/planning-center-models/weeks-grid";
import type { WeeksGridRow } from "@pcobooster/planning-center-models/weeks-grid";
import { buildWeeksPeople } from "@pcobooster/planning-center-models/weeks-people";
import type { WeeksPeopleRow } from "@pcobooster/planning-center-models/weeks-people";

import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import type { WeeksGridView } from "@/lib/weeks-view";

export interface PaperEntry {
  readonly key: string;
  /** Who serves, or where, depending on what the row names. */
  readonly text: string;
  readonly confirmed: boolean;
}

export interface PaperCell {
  readonly entries: readonly PaperEntry[];
  /** Spots nobody fills yet, each a line to write a name on. */
  readonly open: number;
}

export interface PaperRow {
  readonly key: string;
  readonly label: string;
  /** One cell per plan, in plan order. */
  readonly cells: readonly PaperCell[];
}

export interface PaperTeam {
  readonly id: string;
  readonly name: string;
  readonly rows: readonly PaperRow[];
}

const positionRow = ({ key, positionName, cells }: WeeksGridRow): PaperRow => ({
  key,
  label: positionName,
  cells: cells.map((position) => ({
    entries: (position?.filledPeople ?? []).flatMap((person) => {
      const status = getPlanPersonStatusValue(person);
      return status === "declined"
        ? []
        : [
            {
              key: person.planPersonId,
              text: person.name,
              confirmed: status === "confirmed",
            },
          ];
    }),
    open: position === null ? 0 : openSlotCount(position),
  })),
});

const personRow = ({ person, cells }: WeeksPeopleRow): PaperRow => ({
  key: person.id,
  label: person.name,
  cells: cells.map(({ assignments }) => ({
    entries: assignments.map(
      ({ onTeam, person: scheduled, position, teamName }) => ({
        key: scheduled.planPersonId,
        text: onTeam ? position.name : `${position.name}, ${teamName}`,
        confirmed: getPlanPersonStatusValue(scheduled) === "confirmed",
      })
    ),
    open: 0,
  })),
});

/**
 * The weeks as they go on a wall: who serves where, and nothing about who is away or turned a
 * week down. People come by name, so each finds their own row.
 */
export const buildWeeksPaper = (
  view: WeeksGridView,
  plans: readonly (readonly TeamPositionGroup[])[]
): PaperTeam[] =>
  buildWeeksGrid(plans).flatMap(({ teamId, teamName, rows }) => {
    const listed =
      view === "people"
        ? buildWeeksPeople(teamId, plans, [])
            .toSorted((a, b) => a.person.name.localeCompare(b.person.name))
            .map(personRow)
        : rows.map(positionRow);
    const used = listed.filter(({ cells }) =>
      cells.some(({ entries, open }) => entries.length > 0 || open > 0)
    );
    return used.length === 0
      ? []
      : [{ id: teamId, name: teamName, rows: used }];
  });

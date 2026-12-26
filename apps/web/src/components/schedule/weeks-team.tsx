import { weekConflicts } from "@pcobooster/client/team-away";
import { emptyPosition } from "@pcobooster/planning-center-models/add-position";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { splitUsuallyOpen } from "@pcobooster/planning-center-models/weeks-grid";
import type {
  WeeksGridRow,
  WeeksGridTeam,
} from "@pcobooster/planning-center-models/weeks-grid";
import { useState } from "react";
import type { ReactNode } from "react";

import { UsuallyOpenToggle } from "@/components/schedule/usually-open-toggle";
import {
  positionColumnClassName,
  weekColumnClassName,
} from "@/components/schedule/weeks-skeletons";
import { WeeksTeamHeading } from "@/components/schedule/weeks-team-heading";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useScarceCover } from "@/hooks/use-scarce-cover";
import { useTeamAway } from "@/hooks/use-team-away";
import type { WeekPlan } from "@/hooks/use-weeks";

/** One team's rows, with who is away counted in its heading and marked where they serve. */
export const WeeksTeam = ({
  serviceTypeId,
  team,
  weeks,
  folded,
  onFold,
  renderCell,
}: {
  serviceTypeId: string;
  team: WeeksGridTeam;
  weeks: readonly WeekPlan[];
  folded: boolean;
  /** Folds the team or opens it again; absent while it has to stay open. */
  onFold: (() => void) | undefined;
  renderCell: (cell: {
    week: WeekPlan;
    position: TeamPosition | null;
    /** The row's position with nobody on it, for a week that doesn't use it. */
    unusedPosition: TeamPosition | null;
    conflicts: ReturnType<typeof weekConflicts> | undefined;
    /** Everyone on the team who is away that week; undefined until that is known. */
    awayIds: ReadonlySet<string> | undefined;
    /** How few people are left for its open spots; null while there is a choice. */
    cover: string | null;
    /** Only the spots usually left open, which a lineup under review leaves alone. */
    usuallyOpen: boolean;
  }) => ReactNode;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLTableCellElement>();
  const query = useTeamAway({
    serviceTypeId,
    teamId: team.teamId,
    weeks,
    onScreen: beenOnScreen && !folded,
  });
  const coverOf = useScarceCover(serviceTypeId, team.teamId, query.data);
  const conflicts = weeks.map((week) =>
    weekConflicts(query.data, week, orgTimeZone)
  );
  const awayIds = weeks.map(({ plan }) => {
    const members = query.data?.byPlanId.get(plan.id);
    return members === undefined
      ? undefined
      : new Set(members.map(({ person }) => person.id));
  });
  const [showsUsuallyOpen, setShowsUsuallyOpen] = useState(false);
  const { rows, usuallyOpenRows, usuallyOpenCount } = splitUsuallyOpen(
    team.rows
  );
  const renderRow = (row: WeeksGridRow, usuallyOpen: boolean) => {
    const used = row.cells.find((cell) => cell !== null);
    return (
      <tr key={usuallyOpen ? `${row.key}:usually-open` : row.key}>
        <th
          scope="row"
          className={`${positionColumnClassName} bg-card border-border/60 border-t py-3.5 text-sm font-medium`}
        >
          {row.positionName}
        </th>
        {weeks.map((week, index) => (
          <td
            key={week.plan.id}
            className={`${weekColumnClassName} border-border/60 border-t py-1`}
          >
            {renderCell({
              week,
              position: row.cells[index] ?? null,
              unusedPosition:
                usuallyOpen || used === undefined
                  ? null
                  : emptyPosition({ ...used, teamName: team.teamName }),
              cover: usuallyOpen
                ? null
                : coverOf(week, row.cells[index] ?? null),
              conflicts: conflicts[index],
              awayIds: awayIds[index],
              usuallyOpen,
            })}
          </td>
        ))}
      </tr>
    );
  };
  return (
    <tbody>
      <WeeksTeamHeading
        ref={ref}
        serviceTypeId={serviceTypeId}
        teamId={team.teamId}
        teamName={team.teamName}
        weeks={weeks}
        folded={folded}
        onFold={onFold}
        query={query}
      />
      {folded ? null : rows.map((row) => renderRow(row, false))}
      {folded || usuallyOpenCount === 0 ? null : (
        <tr>
          <td
            colSpan={weeks.length + 1}
            className="border-border/60 border-t py-1"
          >
            <div className="sticky left-0 w-fit px-1">
              <UsuallyOpenToggle
                count={usuallyOpenCount}
                open={showsUsuallyOpen}
                onToggle={() => {
                  setShowsUsuallyOpen((shown) => !shown);
                }}
              />
            </div>
          </td>
        </tr>
      )}
      {showsUsuallyOpen && !folded
        ? usuallyOpenRows.map((row) => renderRow(row, true))
        : null}
    </tbody>
  );
};

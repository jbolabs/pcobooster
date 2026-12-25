import { weekConflicts } from "@pcobooster/client/team-away";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import type { buildWeeksGrid } from "@pcobooster/planning-center-models/weeks-grid";
import type { ReactNode } from "react";

import {
  positionColumnClassName,
  weekColumnClassName,
} from "@/components/schedule/weeks-skeletons";
import { WeeksTeamHeading } from "@/components/schedule/weeks-team-heading";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useTeamAway } from "@/hooks/use-team-away";
import type { WeekPlan } from "@/hooks/use-weeks";

type WeeksGridTeam = ReturnType<typeof buildWeeksGrid>[number];

/** One team's rows, with who is away counted in its heading and marked where they serve. */
export const WeeksTeam = ({
  serviceTypeId,
  team,
  weeks,
  renderCell,
}: {
  serviceTypeId: string;
  team: WeeksGridTeam;
  weeks: readonly WeekPlan[];
  renderCell: (cell: {
    week: WeekPlan;
    position: TeamPosition | null;
    conflicts: ReturnType<typeof weekConflicts> | undefined;
  }) => ReactNode;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLTableCellElement>();
  const query = useTeamAway({
    serviceTypeId,
    teamId: team.teamId,
    weeks,
    onScreen: beenOnScreen,
  });
  const conflicts = weeks.map((week) =>
    weekConflicts(query.data, week, orgTimeZone)
  );
  return (
    <tbody>
      <WeeksTeamHeading
        ref={ref}
        teamName={team.teamName}
        weeks={weeks}
        query={query}
      />
      {team.rows.map((row) => (
        <tr key={row.key}>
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
                conflicts: conflicts[index],
              })}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
};

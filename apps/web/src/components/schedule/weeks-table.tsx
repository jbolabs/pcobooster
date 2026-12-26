import { buildWeeksGrid } from "@pcobooster/planning-center-models/weeks-grid";
import type { ReactNode } from "react";

import { PhoneSideScroll } from "@/components/page-shell";
import { ShownWeeksContext } from "@/components/schedule/shown-weeks";
import { WeekCell, WeekHeading } from "@/components/schedule/weeks-cells";
import type { WeeksFill } from "@/components/schedule/weeks-cells";
import { WeeksDrag } from "@/components/schedule/weeks-drag";
import { WeeksPeopleTeam } from "@/components/schedule/weeks-people-team";
import {
  positionColumnClassName,
  positionColumnWidth,
  weekColumnClassName,
  weekColumnWidth,
  WeeksGridSkeleton,
} from "@/components/schedule/weeks-skeletons";
import { WeeksTeam } from "@/components/schedule/weeks-team";
import { WeeksUnanswered } from "@/components/schedule/weeks-unanswered";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import type { WeekPlan } from "@/hooks/use-weeks";
import { weekDateLabels } from "@/lib/schedule/week-date-labels";
import type { WeeksView } from "@/lib/weeks-view";

/** Waits for every week's teams, so it isn't said too early. */
const NoWeekPositions = ({ weeks }: { weeks: readonly WeekPlan[] }) =>
  weeks.every(({ groups }) => groups?.length === 0) ? (
    <tbody>
      <tr>
        <td
          colSpan={weeks.length + 1}
          className="text-muted-foreground border-border/60 border-t px-3.5 py-3 text-sm"
        >
          <span className="sticky left-3.5">No positions yet</span>
        </td>
      </tr>
    </tbody>
  ) : null;

/** The weeks' dates in one line, for the top of a phone. */
const WeekDates = ({
  weeks,
  dateLabels,
}: {
  weeks: readonly WeekPlan[];
  dateLabels: readonly string[];
}) => (
  <div className="flex py-2 text-sm font-semibold">
    <span className={`${positionColumnWidth} bg-card sticky left-0`} />
    {weeks.map(({ plan }, index) => (
      <span key={plan.id} className={`${weekColumnWidth} px-3`}>
        {dateLabels[index]}
      </span>
    ))}
  </div>
);

const NO_WEEKS: readonly WeekPlan[] = [];

/** One service type's coming weeks, with all its teams or only some. */
export const WeeksTable = ({
  serviceTypeId,
  view,
  weeks,
  isPending,
  teamIds,
  steps,
  fill,
}: {
  serviceTypeId: string;
  view: WeeksView;
  weeks: readonly WeekPlan[];
  /** Whether the plans themselves are still loading. */
  isPending: boolean;
  /** The only teams to show and count; every team when absent. */
  teamIds?: ReadonlySet<string>;
  /** Goes to earlier and later weeks, in the grid's empty corner. */
  steps?: ReactNode;
  fill?: WeeksFill;
}) => {
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const dateLabels = weekDateLabels(
    weeks.map(({ dateKey }) => dateKey),
    useOrganizationTimeZone()
  );
  const shown = weeks.map((week): WeekPlan => ({
    ...week,
    groups:
      teamIds === undefined
        ? week.groups
        : week.groups?.filter(({ teamId }) => teamIds.has(teamId)),
  }));
  if (view === "unanswered") {
    return (
      <WeeksUnanswered
        serviceTypeId={serviceTypeId}
        weeks={shown}
        dateLabels={dateLabels}
        isPending={isPending}
      />
    );
  }
  return (
    <PhoneSideScroll
      headings={<WeekDates weeks={weeks} dateLabels={dateLabels} />}
    >
      {isPending ? <WeeksGridSkeleton /> : null}
      {!isPending && weeks.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No upcoming plans</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : null}
      {weeks.length === 0 ? null : (
        <ShownWeeksContext value={fill?.reviewing === true ? NO_WEEKS : weeks}>
          {/* `clip` rounds the corners without a scroll box, so the headings still stick. */}
          <WeeksDrag
            serviceTypeId={serviceTypeId}
            weeks={weeks}
            disabled={fill?.reviewing === true}
          >
            <div className="bg-card border-border/60 w-fit overflow-clip rounded-xl border">
              <table className="border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className={`${positionColumnClassName} bg-card top-0 z-20`}
                    >
                      <span className="sr-only">
                        {view === "people" ? "Person" : "Position"}
                      </span>
                      {steps}
                    </th>
                    {shown.map((week, index) => (
                      <th
                        key={week.plan.id}
                        scope="col"
                        className={`${weekColumnClassName} bg-card top-0 z-[15] snap-start scroll-ml-28 py-2 text-left md:sticky`}
                      >
                        <WeekHeading
                          serviceTypeId={serviceTypeId}
                          week={week}
                          dateLabel={dateLabels[index] ?? ""}
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                {buildWeeksGrid(shown.map(({ groups }) => groups)).map(
                  (team) =>
                    view === "people" ? (
                      <WeeksPeopleTeam
                        key={`${team.teamId}:${weeks[0]?.plan.id}`}
                        serviceTypeId={serviceTypeId}
                        teamId={team.teamId}
                        teamName={team.teamName}
                        // Every team, so someone on another one that week isn't shown as free.
                        weeks={weeks}
                      />
                    ) : (
                      <WeeksTeam
                        key={`${team.teamId}:${weeks[0]?.plan.id}`}
                        serviceTypeId={serviceTypeId}
                        team={team}
                        weeks={weeks}
                        renderCell={({
                          week,
                          position,
                          conflicts,
                          awayIds,
                          cover,
                          usuallyOpen,
                        }) => (
                          <WeekCell
                            serviceTypeId={serviceTypeId}
                            week={week}
                            position={position}
                            canSchedule={canScheduleTeam(team.teamId)}
                            conflicts={conflicts}
                            awayIds={awayIds}
                            cover={cover}
                            fill={usuallyOpen ? undefined : fill}
                          />
                        )}
                      />
                    )
                )}
                <NoWeekPositions weeks={shown} />
              </table>
            </div>
          </WeeksDrag>
        </ShownWeeksContext>
      )}
    </PhoneSideScroll>
  );
};

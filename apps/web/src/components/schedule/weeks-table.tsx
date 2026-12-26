import { buildWeeksGrid } from "@pcobooster/planning-center-models/weeks-grid";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { HoverLabel } from "@/components/ui/hover-card";
import { useFoldedTeams } from "@/hooks/use-folded-teams";
import { useGridArrowKeys } from "@/hooks/use-grid-arrow-keys";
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

/** Folds every team to one line, or opens them all. */
const FoldTeams = ({
  teamIds,
  foldedIds,
  onFold,
}: {
  teamIds: readonly string[];
  foldedIds: ReadonlySet<string>;
  onFold: (teamIds: readonly string[], folded: boolean) => void;
}) => {
  const allFolded = teamIds.every((id) => foldedIds.has(id));
  const label = allFolded ? "Open teams" : "Fold teams";
  return (
    <span className="-mr-2 ml-auto pt-1 max-md:hidden">
      <HoverLabel
        label={label}
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={() => {
              onFold(teamIds, !allFolded);
            }}
          />
        }
      >
        {allFolded ? (
          <ChevronsUpDown aria-hidden />
        ) : (
          <ChevronsDownUp aria-hidden />
        )}
      </HoverLabel>
    </span>
  );
};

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
  const teams = buildWeeksGrid(shown.map(({ groups }) => groups));
  const { foldedIds, setFolded } = useFoldedTeams();
  // A lineup under review has to be seen before it is added.
  const isReviewing = fill?.reviewing === true;
  const canFold = !isReviewing;
  const foldOf = (teamId: string) => {
    const folded = canFold && foldedIds.has(teamId);
    return {
      folded,
      onFold: canFold
        ? () => {
            setFolded([teamId], !folded);
          }
        : undefined,
    };
  };
  const tableRef = useGridArrowKeys();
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
              <table
                ref={tableRef}
                // Focus moved by key stops clear of the pinned dates and names.
                className="border-separate border-spacing-0 [&_:is(td,thead)_:is(a,button)]:scroll-ml-32 md:[&_:is(td,thead)_:is(a,button)]:scroll-ml-48 md:[&_tbody_:is(a,button)]:scroll-mt-24"
              >
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className={`${positionColumnClassName} bg-card top-0 z-20`}
                    >
                      <span className="sr-only">
                        {view === "people" ? "Person" : "Position"}
                      </span>
                      <span className="flex items-start justify-between">
                        {steps}
                        {canFold && teams.length > 1 ? (
                          <FoldTeams
                            teamIds={teams.map(({ teamId }) => teamId)}
                            foldedIds={foldedIds}
                            onFold={setFolded}
                          />
                        ) : null}
                      </span>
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
                {teams.map((team) =>
                  view === "people" ? (
                    <WeeksPeopleTeam
                      key={`${team.teamId}:${weeks[0]?.plan.id}`}
                      serviceTypeId={serviceTypeId}
                      teamId={team.teamId}
                      teamName={team.teamName}
                      // Every team, so someone on another one that week isn't shown as free.
                      weeks={weeks}
                      {...foldOf(team.teamId)}
                    />
                  ) : (
                    <WeeksTeam
                      key={`${team.teamId}:${weeks[0]?.plan.id}`}
                      serviceTypeId={serviceTypeId}
                      team={team}
                      weeks={weeks}
                      onFillPosition={
                        !isReviewing && canScheduleTeam(team.teamId)
                          ? fill?.onFillPosition
                          : undefined
                      }
                      {...foldOf(team.teamId)}
                      renderCell={({
                        week,
                        position,
                        unusedPosition,
                        conflicts,
                        awayIds,
                        cover,
                        usuallyOpen,
                      }) => (
                        <WeekCell
                          serviceTypeId={serviceTypeId}
                          week={week}
                          position={position}
                          unusedPosition={unusedPosition}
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

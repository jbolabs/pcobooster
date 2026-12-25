import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { suggestPlanSources } from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import {
  filledRosterSeats,
  openSlotCount,
} from "@pcobooster/planning-center-models/open-seats";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useMemo, useState } from "react";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import { LineupReview } from "@/components/schedule/fill-lineup-dialog";
import type { PlanRef } from "@/components/schedule/fill-lineup-dialog";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useEarlierPlans } from "@/hooks/use-plan-sources";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { planDayLabel } from "@/lib/plan-day-label";
import { isUpcoming } from "@/lib/schedule/upcoming";

/** Nobody is on the plan and nothing on it asks for anyone. */
const hasNoTeam = (groups: readonly TeamPositionGroup[]): boolean =>
  groups.every(({ positions }) =>
    positions.every(
      (position) =>
        openSlotCount(position) === 0 &&
        (position.filledPeople ?? []).length === 0
    )
  );

const EmptyNote = ({ children }: { children: string }) => (
  <p className="text-muted-foreground py-10 text-center text-sm">{children}</p>
);

const TeamSkeleton = () => (
  <div className="flex flex-col gap-5 px-4 py-4 md:px-0" aria-busy>
    <Skeleton variant="text" className="h-3.5 w-2/5" />
    <Skeleton variant="text" className="h-3.5 w-3/5" />
    <Skeleton variant="text" className="h-3.5 w-1/2" />
  </div>
);

const EarlierTeamReview = ({
  source,
  plan,
  onClose,
}: {
  source: DatedPlan;
  plan: PlanRef;
  onClose: () => void;
}) => {
  const query = useQuery(
    createTeamPositionsQueryOptions(
      plan.serviceTypeId,
      source.plan.id,
      source.plan.seriesId ?? null
    )
  );
  const team = useMemo(() => {
    if (query.data === undefined) {
      return null;
    }
    const filled = filledRosterSeats(plan.planId, query.data);
    return {
      seats: filled.map(({ seat }) => seat),
      people: new Map(
        filled.flatMap(({ seat, person }) =>
          person === null ? [] : [[seat.key, person] as const]
        )
      ),
    };
  }, [plan.planId, query.data]);

  return (
    <QueryDataBoundary query={query} title="Couldn’t load that team">
      {team === null ? <TeamSkeleton /> : null}
      {team?.seats.length === 0 ? (
        <EmptyNote>No one was scheduled</EmptyNote>
      ) : null}
      {team !== null && team.seats.length > 0 ? (
        <LineupReview
          seats={team.seats}
          plan={plan}
          earlierTeam={team.people}
          onClose={onClose}
        />
      ) : null}
    </QueryDataBoundary>
  );
};

const EarlierTeamPicker = ({
  plan,
  onClose,
}: {
  plan: PlanRef;
  onClose: () => void;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const day = formatCalendarDayInTimeZone(new Date(plan.dateKey), orgTimeZone);
  const { history, pastPlans, reachingBack } = useEarlierPlans(
    plan.serviceTypeId,
    day
  );
  const [chosenId, setChosenId] = useState<string | null>(null);
  const earlier = pastPlans.filter((dated) => dated.plan.id !== plan.planId);
  const suggestions = suggestPlanSources(earlier, day);
  const suggestedIds = new Set(suggestions.map(({ plan: { id } }) => id));
  const source =
    earlier.find(({ plan: { id } }) => id === chosenId) ?? suggestions[0];

  if (history.isPending || (chosenId === null && reachingBack)) {
    return <TeamSkeleton />;
  }
  return (
    <QueryDataBoundary query={history} title="Couldn’t load earlier plans">
      {source === undefined ? (
        <EmptyNote>No earlier plans</EmptyNote>
      ) : (
        <>
          <div className="max-md:px-4 max-md:pt-3">
            <NativeSelect
              aria-label="Earlier plan"
              className="w-full"
              value={source.plan.id}
              onChange={(event) => {
                setChosenId(event.target.value);
              }}
            >
              {suggestions.map(({ plan: { id }, day: planDay, reason }) => (
                <NativeSelectOption key={id} value={id}>
                  {`${reason}, ${planDayLabel(planDay)}`}
                </NativeSelectOption>
              ))}
              {earlier.map(({ plan: { id }, day: planDay }) =>
                suggestedIds.has(id) ? null : (
                  <NativeSelectOption key={id} value={id}>
                    {planDayLabel(planDay)}
                  </NativeSelectOption>
                )
              )}
            </NativeSelect>
          </div>
          <EarlierTeamReview
            key={source.plan.id}
            source={source}
            plan={plan}
            onClose={onClose}
          />
        </>
      )}
    </QueryDataBoundary>
  );
};

/** On a plan without a team, brings back an earlier plan's, to review before anyone is added. */
export const EarlierTeamButton = ({
  groups,
  serviceTypeId,
  planId,
  dateKey,
}: {
  groups: readonly TeamPositionGroup[] | undefined;
  serviceTypeId: string;
  planId: string;
  dateKey: string | null;
}) => {
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const [open, setOpen] = useState(false);
  if (dateKey === null) {
    return null;
  }
  const canBringBack =
    groups !== undefined &&
    hasNoTeam(groups) &&
    isUpcoming(dateKey) &&
    // Someone who schedules only the teams they lead can't fill a whole plan.
    abilities?.scheduleAllTeams !== false;

  return (
    <>
      {canBringBack ? (
        <Button
          type="button"
          variant="secondary"
          className="w-full md:w-fit"
          onClick={() => {
            setOpen(true);
          }}
        >
          <History aria-hidden />
          Use an earlier team
        </Button>
      ) : null}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-lg">
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Earlier team</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          {open ? (
            <EarlierTeamPicker
              plan={{ serviceTypeId, planId, dateKey }}
              onClose={() => {
                setOpen(false);
              }}
            />
          ) : null}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
};

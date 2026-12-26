import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  churchOccasion,
  suggestTeamSources,
} from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import { earlierTeamSeats } from "@pcobooster/planning-center-models/open-seats";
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
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { planDayLabel } from "@/lib/plan-day-label";
import { isUpcoming } from "@/lib/schedule/upcoming";

type Groups = readonly TeamPositionGroup[];

const NO_GROUPS: Groups = [];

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
  groups,
  onClose,
}: {
  source: DatedPlan;
  plan: PlanRef;
  groups: Groups;
  onClose: () => void;
}) => {
  const query = useQuery(
    createTeamPositionsQueryOptions(
      plan.serviceTypeId,
      source.plan.id,
      source.plan.seriesId ?? null
    )
  );
  const { canScheduleTeam } = usePlanControls(plan.serviceTypeId);
  const { data: earlier } = query;
  const team = useMemo(() => {
    if (earlier === undefined) {
      return null;
    }
    const seatsToFill = (current: Groups) =>
      earlierTeamSeats(plan.planId, earlier, current).filter(({ seat }) =>
        canScheduleTeam(seat.teamId)
      );
    const left = seatsToFill(groups);
    return {
      hadPeople: seatsToFill([]).length > 0,
      seats: left.map(({ seat }) => seat),
      people: new Map(
        left.flatMap(({ seat, person }) =>
          person === null ? [] : [[seat.key, person] as const]
        )
      ),
    };
  }, [canScheduleTeam, groups, earlier, plan.planId]);

  return (
    <QueryDataBoundary query={query} title="Couldn’t load that team">
      {team === null ? <TeamSkeleton /> : null}
      {team?.seats.length === 0 ? (
        <EmptyNote>
          {team.hadPeople ? "Everyone’s on this plan" : "No one was scheduled"}
        </EmptyNote>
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
  groups,
  onClose,
}: {
  plan: PlanRef;
  groups: Groups;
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
  const suggestions = suggestTeamSources(earlier, day);
  const suggestedIds = new Set(suggestions.map(({ plan: { id } }) => id));
  const source =
    earlier.find(({ plan: { id } }) => id === chosenId) ?? suggestions[0];

  const occasionLoading =
    chosenId === null && reachingBack && churchOccasion(day) !== null;
  if (history.isPending || occasionLoading) {
    return <TeamSkeleton />;
  }
  return (
    <QueryDataBoundary query={history} title="Couldn’t load earlier plans">
      {source === undefined ? (
        <EmptyNote>No earlier plans</EmptyNote>
      ) : (
        <>
          <div className="max-md:px-4">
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
            groups={groups}
            onClose={onClose}
          />
        </>
      )}
    </QueryDataBoundary>
  );
};

/** Brings an earlier plan's team to this one, to review before anyone is added. */
export const EarlierTeamButton = ({
  groups,
  serviceTypeId,
  planId,
  dateKey,
}: {
  groups: Groups | undefined;
  serviceTypeId: string;
  planId: string;
  dateKey: string | null;
}) => {
  const controls = usePlanControls(serviceTypeId);
  const [open, setOpen] = useState(false);
  /** The plan as it was on opening, so rows stay put while people are added. */
  const [groupsBefore, setGroupsBefore] = useState(NO_GROUPS);
  if (dateKey === null) {
    return null;
  }
  const canBringBack =
    groups !== undefined && isUpcoming(dateKey) && controls.schedule;

  return (
    <>
      {canBringBack ? (
        <Button
          type="button"
          variant="secondary"
          className="flex-1 md:flex-none"
          onClick={() => {
            setGroupsBefore(groups);
            setOpen(true);
          }}
        >
          <History aria-hidden />
          Earlier team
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
              groups={groupsBefore}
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

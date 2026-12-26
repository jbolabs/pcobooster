import { personWeek } from "@pcobooster/planning-center-models/more-weeks";
import type { PersonWeek } from "@pcobooster/planning-center-models/more-weeks";
import { passedPreferences } from "@pcobooster/planning-center-models/passed-preferences";
import { describeSchedulePreference } from "@pcobooster/planning-center-models/scheduling-preferences";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { TirednessScore } from "@/components/people/tiredness-score";
import { LaterPlansForm } from "@/components/schedule/later-plans-form";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
} from "@/components/ui/responsive-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSectionAccess } from "@/hooks/use-planning-center-access";
import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { useScheduleWeeks } from "@/hooks/use-schedule-weeks";
import type { OpenWeek, TakenWeek } from "@/hooks/use-schedule-weeks";
import { useServingElsewhere } from "@/hooks/use-serving-elsewhere";
import { useTeamAway } from "@/hooks/use-team-away";
import { teamPositionPeopleQueryOptions } from "@/hooks/use-team-position-people";
import { useTeamTiredness } from "@/hooks/use-team-tiredness";
import type { WeekPlan } from "@/hooks/use-weeks";
import { isWaiting } from "@/lib/is-waiting";
import { listNames } from "@/lib/list-names";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";
import { isUpcoming } from "@/lib/schedule/upcoming";

const effectOf = (
  week: PersonWeek,
  isAway: boolean,
  elsewhere: readonly string[]
): string => {
  if (week.kind === "scheduled") {
    return listNames(week.positionNames);
  }
  if (week.kind === "declined") {
    return "Declined";
  }
  if (isAway) {
    return "Away";
  }
  if (week.kind === "full") {
    return "Filled";
  }
  return elsewhere.length === 0 ? "Open" : `Also on ${listNames(elsewhere)}`;
};

const plansLabel = (count: number): string =>
  count === 1 ? "1 plan" : `${count} plans`;

const saveLabel = (on: number, off: number): string => {
  if (on > 0 && off === 0) {
    return `Schedule on ${plansLabel(on)}`;
  }
  return off > 0 && on === 0 ? `Take off ${plansLabel(off)}` : "Save";
};

interface ChosenWeek {
  readonly planId: string;
  readonly date: Date;
}

/** How tired they are, and how often they asked to serve, which turns amber once these weeks pass it. */
const PersonPace = ({
  personId,
  position,
  weeks,
}: {
  personId: string;
  position: TeamPosition;
  /** The weeks they would serve. */
  weeks: readonly ChosenWeek[];
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const members = useMemo(() => [{ id: personId }], [personId]);
  const tiredness = useTeamTiredness(members, true);
  const days = tiredness.daysById.get(personId);
  const { data } = useQuery(teamPositionPeopleQueryOptions(position.teamId));
  const member = data?.positions
    .find(({ id }) => id === position.id)
    ?.people.find((person) => person.personId === personId);
  const schedulePreference = member?.schedulePreference ?? null;
  const preferredWeeks = member?.preferredWeeks ?? [];
  const asked = describeSchedulePreference(schedulePreference, preferredWeeks);
  const isPassed =
    passedPreferences(
      weeks.map((week) => ({
        ...week,
        preferences: [{ schedulePreference, preferredWeeks }],
      })),
      orgTimeZone
    ).length > 0;
  return (
    <span className="flex min-h-5 flex-wrap items-baseline gap-x-3">
      {days === undefined && tiredness.isPending ? (
        <Skeleton variant="text" className="h-3.5 w-16" />
      ) : null}
      {days === undefined ? null : <TirednessScore days={days} />}
      {asked === null ? null : (
        <span className={isPassed ? "text-status-scheduled" : undefined}>
          {asked}
          {isPassed ? (
            <span className="sr-only">, which these weeks go against</span>
          ) : null}
        </span>
      )}
    </span>
  );
};

interface MoreWeeksProps {
  serviceTypeId: string;
  /** What they can be scheduled as, all on one team. */
  positions: readonly [TeamPosition, ...TeamPosition[]];
  person: { personId: string; name: string; photoThumbnailUrl?: string | null };
  /** The weeks to choose from. */
  weeks: readonly WeekPlan[];
  /** The plan ticked to begin with. */
  startOn?: string;
}

const MoreWeeksForm = ({
  serviceTypeId,
  positions,
  person: { personId, name, photoThumbnailUrl },
  weeks,
  startOn,
  onClose,
}: MoreWeeksProps & { onClose: () => void }) => {
  const [positionId, setPositionId] = useState(positions[0].id);
  const position =
    positions.find(({ id }) => id === positionId) ?? positions[0];
  /** The weeks ticked or unticked here, by plan id. */
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(
    () => new Map(startOn === undefined ? [] : [[startOn, true]])
  );
  const { people: canSeePeople } = useSectionAccess();
  const schedule = useScheduleWeeks(serviceTypeId);
  const scheduleOnce = useMutateOnce(schedule);
  const awayQuery = useTeamAway({
    serviceTypeId,
    teamId: position.teamId,
    weeks,
    onScreen: true,
  });
  const loading = isWaiting(awayQuery);
  const elsewhere = useServingElsewhere({
    personId,
    serviceTypeId,
    instants: weeks.map(({ dateKey }) => dateKey),
    enabled: canSeePeople,
  });
  const entries = weeks.map(({ plan, dateKey, groups }) => {
    const known =
      groups === undefined ? null : personWeek(groups, personId, position);
    const isAway =
      awayQuery.data?.byPlanId
        .get(plan.id)
        ?.some(({ person }) => person.id === personId) === true;
    const planPersonId =
      known?.kind === "scheduled" &&
      isSavedPlanPersonId(known.planPersonId) &&
      isUpcoming(dateKey)
        ? known.planPersonId
        : null;
    const openPosition =
      known?.kind === "open" && !isAway && !loading ? known.position : null;
    const otherServices = elsewhere.namesOn(dateKey);
    const isOn = known?.kind === "scheduled";
    const canChoose = planPersonId !== null || openPosition !== null;
    return {
      plan: { ...plan, sortDate: new Date(dateKey) },
      dateKey,
      effect:
        known === null || (loading && known.kind === "open")
          ? null
          : effectOf(known, isAway, otherServices),
      isWarning: openPosition !== null && otherServices.length > 0,
      planPersonId,
      openPosition,
      canChoose,
      checked: canChoose ? (choices.get(plan.id) ?? isOn) : isOn,
    };
  });
  const added = entries.flatMap(
    ({ plan, dateKey, openPosition, checked }): OpenWeek[] =>
      openPosition !== null && checked
        ? [{ planId: plan.id, dateKey, position: openPosition }]
        : []
  );
  const left = entries.flatMap(
    ({ plan, dateKey, planPersonId, checked }): TakenWeek[] =>
      planPersonId !== null && !checked
        ? [{ planId: plan.id, dateKey, planPersonId }]
        : []
  );
  return (
    <LaterPlansForm
      title="Choose weeks"
      source={
        <>
          <ReplayMask>{name}</ReplayMask>
          {positions.length === 1 ? `, ${position.name}` : null}
          {canSeePeople ? (
            <PersonPace
              personId={personId}
              position={position}
              weeks={entries.flatMap(({ plan, checked }) =>
                checked ? [{ planId: plan.id, date: plan.sortDate }] : []
              )}
            />
          ) : null}
        </>
      }
      save={{
        label: saveLabel(added.length, left.length),
        canSave: added.length + left.length > 0,
      }}
      rows={entries}
      loading={loading}
      failure={loadFailureOf([awayQuery, ...elsewhere.queries])}
      saving={schedule.isPending}
      onChoose={(planId, checked) => {
        setChoices(new Map(choices).set(planId, checked));
      }}
      onSave={() => {
        scheduleOnce(
          {
            person: { id: personId, fullName: name, photoThumbnailUrl },
            added,
            left,
          },
          { onSuccess: onClose }
        );
      }}
    >
      {positions.length === 1 ? null : (
        <div className="max-md:px-4">
          <NativeSelect
            aria-label="Position"
            className="w-full"
            value={position.id}
            disabled={schedule.isPending}
            onChange={(event) => {
              setPositionId(event.target.value);
            }}
          >
            {positions.map(({ id, name: positionName }) => (
              <NativeSelectOption key={id} value={id}>
                {positionName}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
    </LaterPlansForm>
  );
};

/** Which of the weeks shown someone has a position on: tick to schedule them, untick to take them off. */
export const MoreWeeksDialog = ({
  open,
  onOpenChange,
  ...form
}: MoreWeeksProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
    <ResponsiveDialogContent desktopClassName="sm:max-w-md">
      {open ? (
        <MoreWeeksForm
          {...form}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      ) : null}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);

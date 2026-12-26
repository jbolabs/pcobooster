import { personWeek } from "@pcobooster/planning-center-models/more-weeks";
import type { PersonWeek } from "@pcobooster/planning-center-models/more-weeks";
import type {
  FilledPositionPerson,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { LaterPlansForm } from "@/components/schedule/later-plans-form";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
} from "@/components/ui/responsive-dialog";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { isSavedPlanPersonId } from "@/hooks/use-schedule-cache-optimism";
import { useScheduleWeeks } from "@/hooks/use-schedule-weeks";
import type { OpenWeek, TakenWeek } from "@/hooks/use-schedule-weeks";
import { useTeamAway } from "@/hooks/use-team-away";
import type { WeekPlan } from "@/hooks/use-weeks";
import { isWaiting } from "@/lib/is-waiting";
import { listNames } from "@/lib/list-names";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";
import { isUpcoming } from "@/lib/schedule/upcoming";

const effectOf = (week: PersonWeek, isAway: boolean): string => {
  if (week.kind === "scheduled") {
    return listNames(week.positionNames);
  }
  if (week.kind === "declined") {
    return "Declined";
  }
  if (isAway) {
    return "Away";
  }
  return week.kind === "open" ? "Open" : "Filled";
};

const plansLabel = (count: number): string =>
  count === 1 ? "1 plan" : `${count} plans`;

const saveLabel = (on: number, off: number): string => {
  if (on > 0 && off === 0) {
    return `Schedule on ${plansLabel(on)}`;
  }
  return off > 0 && on === 0 ? `Take off ${plansLabel(off)}` : "Save";
};

interface MoreWeeksProps {
  serviceTypeId: string;
  position: TeamPosition;
  person: FilledPositionPerson & { personId: string };
  /** The weeks to choose from, with the one they are already on. */
  weeks: readonly WeekPlan[];
}

const MoreWeeksForm = ({
  serviceTypeId,
  position,
  person: { personId, name, photoThumbnailUrl },
  weeks,
  onClose,
}: MoreWeeksProps & { onClose: () => void }) => {
  /** The weeks ticked or unticked here, by plan id. */
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(
    () => new Map()
  );
  const schedule = useScheduleWeeks(serviceTypeId);
  const scheduleOnce = useMutateOnce(schedule);
  const awayQuery = useTeamAway({
    serviceTypeId,
    teamId: position.teamId,
    weeks,
    onScreen: true,
  });
  const loading = isWaiting(awayQuery);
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
    const isOn = known?.kind === "scheduled";
    const canChoose = planPersonId !== null || openPosition !== null;
    return {
      plan: { ...plan, sortDate: new Date(dateKey) },
      dateKey,
      effect:
        known === null || (loading && known.kind === "open")
          ? null
          : effectOf(known, isAway),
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
          <ReplayMask>{name}</ReplayMask>, {position.name}
        </>
      }
      save={{
        label: saveLabel(added.length, left.length),
        canSave: added.length + left.length > 0,
      }}
      rows={entries}
      loading={loading}
      failure={loadFailureOf([awayQuery])}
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
    />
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

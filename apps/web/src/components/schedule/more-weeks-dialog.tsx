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
import { useScheduleWeeks } from "@/hooks/use-schedule-weeks";
import { useTeamAway } from "@/hooks/use-team-away";
import type { WeekPlan } from "@/hooks/use-weeks";
import { isWaiting } from "@/lib/is-waiting";
import { listNames } from "@/lib/list-names";
import { loadFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";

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
  const [chosenIds, setChosenIds] = useState<ReadonlySet<string>>(
    () => new Set()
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
    return {
      plan: { ...plan, sortDate: new Date(dateKey) },
      dateKey,
      known,
      effect:
        known === null || (loading && known.kind === "open")
          ? null
          : effectOf(known, isAway),
      canChoose: known?.kind === "open" && !isAway && !loading,
    };
  });
  return (
    <LaterPlansForm
      title="More weeks"
      source={
        <>
          <ReplayMask>{name}</ReplayMask>, {position.name}
        </>
      }
      verb="Schedule"
      rows={entries.map(({ plan, known, effect, canChoose }) => ({
        plan,
        effect,
        checked: known?.kind === "scheduled" || chosenIds.has(plan.id),
        canChoose,
      }))}
      loading={loading}
      failure={loadFailureOf([awayQuery])}
      saving={schedule.isPending}
      onChoose={(planId, checked) => {
        const next = new Set(chosenIds);
        if (checked) {
          next.add(planId);
        } else {
          next.delete(planId);
        }
        setChosenIds(next);
      }}
      onSave={() => {
        scheduleOnce(
          {
            person: { id: personId, fullName: name, photoThumbnailUrl },
            weeks: entries.flatMap(({ plan, dateKey, known, canChoose }) =>
              known?.kind === "open" && canChoose && chosenIds.has(plan.id)
                ? [{ planId: plan.id, dateKey, position: known.position }]
                : []
            ),
          },
          { onSuccess: onClose }
        );
      }}
    />
  );
};

/** Gives someone the position they have one week on the other weeks shown. */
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

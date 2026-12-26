import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { buildEditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import type { RepeatedTime } from "@pcobooster/planning-center-models/repeat-plan-time";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { LaterPlansForm } from "@/components/schedule/later-plans-form";
import {
  planTimeRangeParts,
  timeTypeOptions,
} from "@/components/schedule/plan-time-display";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
} from "@/components/ui/responsive-dialog";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { DatedPlan } from "@/hooks/use-plans-after";
import {
  useRepeatPlanTime,
  useRepeatedTimes,
} from "@/hooks/use-repeat-plan-time";
import type { TimeToRepeat } from "@/hooks/use-repeat-plan-time";

const isToRepeat = (entry: {
  readonly plan: DatedPlan;
  readonly repeated: RepeatedTime | null;
}): entry is TimeToRepeat =>
  entry.repeated?.kind === "add" || entry.repeated?.kind === "change";

/** "Thu 7:00 PM to 9:00 PM"; the plan's own date stands beside it. */
const hoursLabel = (time: PlanTime, timeZone: string) => {
  const { time: hours } = planTimeRangeParts(
    buildEditablePlanTime(time, timeZone)
  );
  return `${formatCalendarDateLabel(time.startsAt, timeZone, "weekday")} ${hours}`;
};

const repeatedLabel = (repeated: RepeatedTime, timeZone: string): string => {
  switch (repeated.kind) {
    case "same": {
      return "Same";
    }
    case "change": {
      return `Now ${hoursLabel(repeated.time, timeZone)}`;
    }
    case "add": {
      return "Not on it yet";
    }
    case "unclear": {
      return "Has more than one";
    }
    default: {
      return repeated satisfies never;
    }
  }
};

const RepeatTimeForm = ({
  source,
  plan,
  times,
  later,
  serviceTypeId,
  onClose,
}: {
  source: PlanTime;
  plan: DatedPlan;
  times: readonly PlanTime[];
  later: readonly DatedPlan[];
  serviceTypeId: string;
  onClose: () => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  const { plans, loading, failure } = useRepeatedTimes(
    source,
    plan,
    times,
    later,
    serviceTypeId
  );
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(
    () => new Map()
  );
  const repeat = useRepeatPlanTime(serviceTypeId);
  const repeatOnce = useMutateOnce(repeat);
  const toRepeat = plans.filter(isToRepeat);
  // Plans that have it already say it belongs there; one without may lack it on purpose.
  const isKnown = plans.some(
    ({ repeated }) => repeated !== null && repeated.kind !== "add"
  );
  const chosen = toRepeat.filter(
    ({ plan: { id }, repeated }) =>
      choices.get(id) ?? (repeated.kind === "change" || !isKnown)
  );
  const chosenIds = new Set(chosen.map(({ plan: { id } }) => id));
  const type = timeTypeOptions.find(({ value }) => value === source.timeType);
  return (
    <LaterPlansForm
      source={`${source.name || type?.label}, ${hoursLabel(source, timeZone)}`}
      verb="Save"
      rows={plans.map(({ plan: to, repeated }) => ({
        plan: to,
        effect: repeated === null ? null : repeatedLabel(repeated, timeZone),
        checked: repeated?.kind === "same" || chosenIds.has(to.id),
        canChoose: repeated?.kind === "add" || repeated?.kind === "change",
      }))}
      loading={loading}
      failure={failure}
      saving={repeat.isPending}
      onChoose={(id, checked) => {
        setChoices(new Map(choices).set(id, checked));
      }}
      onSave={() => {
        repeatOnce({ source, entries: chosen }, { onSuccess: onClose });
      }}
    />
  );
};

/** Puts a time on the plans that follow, changing the one each has or adding it. */
export const RepeatTimeDialog = ({
  source,
  onClose,
  ...form
}: {
  /** Null while closed. */
  source: PlanTime | null;
  plan: DatedPlan;
  times: readonly PlanTime[];
  later: readonly DatedPlan[];
  serviceTypeId: string;
  onClose: () => void;
}) => (
  <ResponsiveDialog
    open={source !== null}
    onOpenChange={(open) => {
      if (!open) {
        onClose();
      }
    }}
  >
    <ResponsiveDialogContent desktopClassName="sm:max-w-md">
      {source === null ? null : (
        <RepeatTimeForm {...form} source={source} onClose={onClose} />
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);

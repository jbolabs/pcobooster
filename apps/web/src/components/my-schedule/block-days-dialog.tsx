import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  blockoutEffects,
  formatDayKey,
  spanDayCount,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { useAddBlockout } from "@/hooks/use-my-schedule-mutations";

const EffectList = ({
  title,
  entries,
  orgTimeZone,
}: {
  title: string;
  entries: readonly MyScheduleEntry[];
  orgTimeZone: string;
}) =>
  entries.length === 0 ? null : (
    <div className="flex flex-col gap-1 text-sm">
      <p className="font-medium">{title}</p>
      <ul className="text-muted-foreground flex flex-col gap-0.5">
        {entries.map((entry) => (
          <li key={entry.id}>
            {formatDayKey(
              formatCalendarDayInTimeZone(entry.sortDate, orgTimeZone)
            )}
            {" · "}
            {entry.serviceTypeName}
          </li>
        ))}
      </ul>
    </div>
  );

const BlockDaysForm = ({
  span,
  todayKey,
  entries,
  orgTimeZone,
  reason,
  onReasonChange,
  onFinish,
}: {
  span: DaySpan;
  todayKey: string;
  entries: readonly MyScheduleEntry[];
  orgTimeZone: string;
  reason: string;
  onReasonChange: (reason: string) => void;
  /** Cancelled or saved, so nothing typed is worth keeping. */
  onFinish: () => void;
}) => {
  const [startDay, setStartDay] = useState(span.startDay);
  const [endDay, setEndDay] = useState(span.endDay);
  const id = useId();
  const addBlockout = useAddBlockout(orgTimeZone);
  const addBlockoutOnce = useMutateOnce(addBlockout);
  const valid = startDay >= todayKey && endDay >= startDay;
  const days = valid ? spanDayCount({ startDay, endDay }) : 0;
  const { declined, kept } = blockoutEffects(
    { startDay, endDay },
    entries,
    orgTimeZone
  );

  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) {
          addBlockoutOnce(
            { startDay, endDay, reason: reason.trim() || undefined },
            { onSuccess: onFinish }
          );
        }
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Block days</ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4">
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor={`${id}-start`}>First day</FieldLabel>
            <Input
              id={`${id}-start`}
              type="date"
              required
              min={todayKey}
              value={startDay}
              onChange={(event) => {
                const next = event.target.value;
                setStartDay(next);
                if (next > endDay) {
                  setEndDay(next);
                }
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-end`}>Last day</FieldLabel>
            <Input
              id={`${id}-end`}
              type="date"
              required
              min={startDay}
              value={endDay}
              onChange={(event) => {
                setEndDay(event.target.value);
              }}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor={`${id}-reason`}>Reason</FieldLabel>
          <Input
            id={`${id}-reason`}
            value={reason}
            maxLength={255}
            autoComplete="off"
            enterKeyHint="done"
            placeholder="Optional, your leaders see it"
            onChange={(event) => {
              onReasonChange(event.target.value);
            }}
          />
        </Field>
        <EffectList
          title={
            declined.length === 1
              ? "This declines a request"
              : `This declines ${declined.length} requests`
          }
          entries={declined}
          orgTimeZone={orgTimeZone}
        />
        <EffectList
          title="You’ll still be serving"
          entries={kept}
          orgTimeZone={orgTimeZone}
        />
      </div>
      <ResponsiveDialogFooter>
        <Button type="button" variant="outline" onClick={onFinish}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || addBlockout.isPending}>
          {addBlockout.isPending ? <Spinner /> : null}
          {days > 1 ? `Block ${days} days` : "Block day"}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};

/** Blocks a stretch of days, naming first what Planning Center will decline because of it. */
export const BlockDaysDialog = ({
  span,
  onClose,
  ...props
}: {
  /** The days picked, or `null` while closed. */
  span: DaySpan | null;
  todayKey: string;
  entries: readonly MyScheduleEntry[];
  orgTimeZone: string;
  onClose: () => void;
}) => {
  // Kept when a press outside closes the dialog.
  const [reason, setReason] = useState("");
  return (
    <ResponsiveDialog
      open={span !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <ResponsiveDialogContent className="sm:max-w-md">
        {span === null ? null : (
          <BlockDaysForm
            key={`${span.startDay}:${span.endDay}`}
            span={span}
            reason={reason}
            onReasonChange={setReason}
            onFinish={() => {
              setReason("");
              onClose();
            }}
            {...props}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

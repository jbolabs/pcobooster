import type { BlockDaysInput } from "@pcobooster/contracts/http/my-schedule";
import {
  addCalendarDaysToDayKey,
  formatCalendarDateLabel,
} from "@pcobooster/planning-center-models/calendar";
import {
  isFullyBlocked,
  spanDayCount,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import {
  MAX_REPEAT_DAYS,
  MAX_REPEATED_SPAN,
  repeatDays,
  weekdayOfMonthLabel,
} from "@pcobooster/planning-center-models/repeat-days";
import type { RepeatEvery } from "@pcobooster/planning-center-models/repeat-days";
import type { UseMutationResult } from "@tanstack/react-query";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useMutateOnce } from "@/hooks/use-mutate-once";

interface BlockDaysProps {
  heading: ReactNode;
  reasonPlaceholder: string;
  todayKey: string;
  /** Days blocked so far, which a repeat passes over. */
  blocked: readonly DaySpan[];
  addBlockouts: UseMutationResult<unknown, Error, readonly BlockDaysInput[]>;
  /** What Planning Center does to the schedule because of these days. */
  renderEffects: (spans: readonly DaySpan[]) => ReactNode;
  onBlocked?: (spans: readonly DaySpan[]) => void;
}

/** How far a repeat goes until someone says otherwise. */
const USUAL_REPEAT_DAYS = 13 * 7;

const REPEATS = ["week", "twoWeeks", "month"] as const satisfies RepeatEvery[];

const repeatLabel = (every: RepeatEvery, startDay: string): string => {
  if (every === "month") {
    // "Every second Sunday" would read as every other one.
    return `Monthly, ${weekdayOfMonthLabel(startDay)}`;
  }
  return every === "week" ? "Every week" : "Every 2 weeks";
};

interface Repeat {
  readonly every: RepeatEvery | null;
  /** Null until someone picks a day. */
  readonly untilDay: string | null;
}

const untilDayOf = ({ untilDay }: Repeat, startDay: string): string =>
  untilDay ?? addCalendarDaysToDayKey(startDay, USUAL_REPEAT_DAYS);

/** Whether the same days are away again, and until when. */
const RepeatFields = ({
  id,
  startDay,
  repeat,
  onChange,
}: {
  id: string;
  startDay: string;
  repeat: Repeat;
  onChange: (repeat: Repeat) => void;
}) => (
  <div className="grid grid-cols-2 gap-3 max-[22rem]:grid-cols-1">
    <Field>
      <FieldLabel htmlFor={`${id}-repeat`}>Repeat</FieldLabel>
      <NativeSelect
        id={`${id}-repeat`}
        className="w-full"
        value={repeat.every ?? ""}
        onChange={(event) => {
          const { value } = event.target;
          onChange({
            ...repeat,
            every: REPEATS.find((every) => every === value) ?? null,
          });
        }}
      >
        <NativeSelectOption value="">Never</NativeSelectOption>
        {REPEATS.map((every) => (
          <NativeSelectOption key={every} value={every}>
            {repeatLabel(every, startDay)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
    {repeat.every === null ? null : (
      <Field>
        <FieldLabel htmlFor={`${id}-until`}>Until</FieldLabel>
        <Input
          id={`${id}-until`}
          type="date"
          required
          min={startDay}
          max={addCalendarDaysToDayKey(startDay, MAX_REPEAT_DAYS)}
          value={untilDayOf(repeat, startDay)}
          onChange={(event) => {
            onChange({ ...repeat, untilDay: event.target.value });
          }}
        />
      </Field>
    )}
  </div>
);

const datesOf = (spans: readonly DaySpan[]): string =>
  spans
    .map(({ startDay }) =>
      formatCalendarDateLabel(
        new Date(`${startDay}T12:00:00Z`),
        "UTC",
        "monthDay"
      )
    )
    .join(", ");

const BlockDaysForm = ({
  span,
  heading,
  reasonPlaceholder,
  todayKey,
  blocked,
  addBlockouts,
  renderEffects,
  onBlocked,
  reason,
  onReasonChange,
  onFinish,
}: BlockDaysProps & {
  span: DaySpan;
  reason: string;
  onReasonChange: (reason: string) => void;
  /** Cancelled or saved, so nothing typed is worth keeping. */
  onFinish: () => void;
}) => {
  const [startDay, setStartDay] = useState(span.startDay);
  const [endDay, setEndDay] = useState(span.endDay);
  const id = useId();
  const addBlockoutsOnce = useMutateOnce(addBlockouts);
  const valid = startDay >= todayKey && endDay >= startDay;
  const [repeat, setRepeat] = useState<Repeat>({ every: null, untilDay: null });
  const canRepeat =
    valid && spanDayCount({ startDay, endDay }) <= MAX_REPEATED_SPAN;
  const every = canRepeat ? repeat.every : null;
  const away: readonly DaySpan[] =
    every === null
      ? [{ startDay, endDay }]
      : repeatDays({ startDay, endDay }, every, untilDayOf(repeat, startDay));
  // A date that was saved before another was refused isn't sent again.
  const chosen =
    every === null
      ? away
      : away.filter((repeated) => !isFullyBlocked(repeated, blocked));
  // What is being sent holds still while its dates turn into blocked ones.
  const spans = addBlockouts.isPending ? addBlockouts.variables : chosen;
  let days = 0;
  for (const sent of valid ? spans : []) {
    days += spanDayCount(sent);
  }

  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (days > 0) {
          addBlockoutsOnce(
            spans.map((sent) => ({
              startDay: sent.startDay,
              endDay: sent.endDay,
              reason: reason.trim() || undefined,
            })),
            {
              onSuccess: () => {
                onFinish();
                onBlocked?.(away);
              },
            }
          );
        }
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>{heading}</ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4">
        <div className="grid grid-cols-2 gap-3 max-[22rem]:grid-cols-1">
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
        {canRepeat ? (
          <RepeatFields
            id={id}
            startDay={startDay}
            repeat={repeat}
            onChange={setRepeat}
          />
        ) : null}
        {every === null ? null : (
          <p className="text-muted-foreground -mt-1 text-sm text-pretty tabular-nums">
            {spans.length === 0 ? "Blocked already" : datesOf(spans)}
          </p>
        )}
        <Field>
          <FieldLabel htmlFor={`${id}-reason`}>Reason</FieldLabel>
          <Input
            id={`${id}-reason`}
            value={reason}
            maxLength={255}
            autoComplete="off"
            enterKeyHint="done"
            placeholder={reasonPlaceholder}
            onChange={(event) => {
              onReasonChange(event.target.value);
            }}
          />
        </Field>
        {days > 0 ? renderEffects(spans) : null}
      </div>
      <ResponsiveDialogFooter>
        <Button type="button" variant="outline" onClick={onFinish}>
          Cancel
        </Button>
        <Button type="submit" disabled={days === 0 || addBlockouts.isPending}>
          {addBlockouts.isPending ? <Spinner /> : null}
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
}: BlockDaysProps & {
  /** The days picked, or `null` while closed. */
  span: DaySpan | null;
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

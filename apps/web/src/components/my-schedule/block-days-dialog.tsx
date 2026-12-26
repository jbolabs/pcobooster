import type { BlockDaysInput } from "@pcobooster/contracts/http/my-schedule";
import { spanDayCount } from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import type { UseMutationResult } from "@tanstack/react-query";
import { useId, useState } from "react";
import type { ReactNode } from "react";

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

interface BlockDaysProps {
  heading: ReactNode;
  reasonPlaceholder: string;
  todayKey: string;
  addBlockouts: UseMutationResult<unknown, Error, readonly BlockDaysInput[]>;
  /** What Planning Center does to the schedule because of these days. */
  renderEffects: (span: DaySpan) => ReactNode;
  onBlocked?: (span: DaySpan) => void;
}

const BlockDaysForm = ({
  span,
  heading,
  reasonPlaceholder,
  todayKey,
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
  const days = valid ? spanDayCount({ startDay, endDay }) : 0;

  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) {
          addBlockoutsOnce(
            [{ startDay, endDay, reason: reason.trim() || undefined }],
            {
              onSuccess: () => {
                onFinish();
                onBlocked?.({ startDay, endDay });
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
        {valid ? renderEffects({ startDay, endDay }) : null}
      </div>
      <ResponsiveDialogFooter>
        <Button type="button" variant="outline" onClick={onFinish}>
          Cancel
        </Button>
        <Button type="submit" disabled={!valid || addBlockouts.isPending}>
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

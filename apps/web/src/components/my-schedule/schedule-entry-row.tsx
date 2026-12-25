import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { useAnswerRequest } from "@/hooks/use-my-schedule-mutations";
import { planWorkspaceLink } from "@/lib/schedule-navigation";

const DeclineButton = ({
  entry,
  variant,
  onDecline,
}: {
  entry: MyScheduleEntry;
  variant: "outline" | "ghost";
  onDecline: (reason: string | undefined) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const reasonId = useId();
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Button
            variant={variant}
            size="sm"
            aria-label={`Decline ${entry.serviceTypeName}`}
          />
        }
      >
        Decline
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        align="end"
        title={`Decline ${entry.serviceTypeName}`}
        showTitle
      >
        <form
          className="flex flex-col gap-3 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setOpen(false);
            onDecline(reason.trim() || undefined);
          }}
        >
          <label htmlFor={reasonId} className="text-sm font-medium">
            Reason
          </label>
          <Input
            id={reasonId}
            value={reason}
            maxLength={255}
            autoComplete="off"
            enterKeyHint="send"
            placeholder="Optional"
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <p className="text-muted-foreground text-sm">
            Only your leader can add you back.
          </p>
          {entry.canAnswerByTime ? (
            <a
              href={`https://services.planningcenteronline.com/plans/${entry.planId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm underline underline-offset-4"
            >
              Decline only some times in Planning Center
            </a>
          ) : null}
          <Button type="submit" variant="destructive">
            Decline
          </Button>
        </form>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

/** One service the person is on or asked to be on, answered in place. */
export const ScheduleEntryRow = ({
  entry,
  orgTimeZone,
  note,
  onPoint,
}: {
  entry: MyScheduleEntry;
  orgTimeZone: string;
  /** What else is on that day, when it matters to the answer. */
  note: string | null;
  onPoint: (pointed: boolean) => void;
}) => {
  const answer = useAnswerRequest();
  const pending = entry.status === "pending";
  const detail = [
    entry.assignment,
    entry.serviceTimes
      // A narrow row wraps between times, never inside one.
      .map((time) => formatTimeOfDay(time, orgTimeZone).replace(" ", "\u00A0"))
      .join(", "),
  ]
    .filter((part) => part !== "")
    .join(" · ");
  const date = (style: "weekday" | "monthDay") =>
    formatCalendarDateLabel(entry.sortDate, orgTimeZone, style);
  return (
    <li
      className="group/entry flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-2.5"
      onPointerEnter={() => {
        onPoint(true);
      }}
      onPointerLeave={() => {
        onPoint(false);
      }}
    >
      <Link
        {...planWorkspaceLink(entry.serviceTypeId, entry.planId)}
        className="focus-visible:ring-ring/50 -mx-2 -my-1 flex min-w-0 flex-1 basis-56 items-start gap-4 rounded-lg px-2 py-1 outline-none focus-visible:ring-2"
      >
        <span className="w-14 shrink-0 text-sm tabular-nums">
          <span className="block font-medium">{date("monthDay")}</span>
          <span className="text-muted-foreground block">{date("weekday")}</span>
        </span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-medium">
            {entry.serviceTypeName}
          </span>
          <span className="text-muted-foreground block">{detail}</span>
          {note === null ? null : (
            <span className="text-status-scheduled block">{note}</span>
          )}
        </span>
      </Link>
      <div className="flex flex-wrap items-center gap-2 max-sm:ml-18 sm:shrink-0">
        <DeclineButton
          entry={entry}
          variant={pending ? "outline" : "ghost"}
          onDecline={(reason) => {
            answer.mutate({ entry, answer: "decline", reason });
          }}
        />
        {pending ? (
          <Button
            size="sm"
            aria-label={`Accept ${entry.serviceTypeName}`}
            onClick={() => {
              answer.mutate({ entry, answer: "accept" });
            }}
          >
            Accept
          </Button>
        ) : null}
      </div>
    </li>
  );
};

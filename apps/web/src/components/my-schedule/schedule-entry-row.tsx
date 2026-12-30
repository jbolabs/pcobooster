import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  formatDayKey,
  otherTimeIdsOf,
  rehearsalLines,
} from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import {
  currentServiceTimes,
  removedTimeNotes,
  serviceTimeNotes,
  timeChangeNote,
} from "@pcobooster/planning-center-models/seen-times";
import { Ellipsis } from "@pcobooster/ui/icons";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";
import type { RefObject } from "react";

import { BlockoutEffects } from "@/components/my-schedule/blockout-effects";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { useAnswerRequest } from "@/hooks/use-my-schedule-mutations";
import { useOpenedFromMenu } from "@/hooks/use-opened-from-menu";
import type {
  OpenedFromMenu,
  PopoverOpener,
} from "@/hooks/use-opened-from-menu";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { useSeenTimes } from "@/hooks/use-seen-times";
import { planWorkspaceLink } from "@/lib/schedule-navigation";
import { cn } from "@/lib/utils";

/** Asks before declining: from its own button on a request, or from the menu of a service already accepted. */
const DeclinePopover = ({
  entry,
  label,
  canAnswerByTime,
  blockDay,
  others,
  orgTimeZone,
  onDecline,
  fromMenu,
}: {
  entry: MyScheduleEntry;
  /** Names the service and positions to a screen reader. */
  label: string;
  canAnswerByTime: boolean;
  /** The service's day, null when it can't be blocked too. */
  blockDay: string | null;
  /** The rest of the person's schedule, to name what blocking the day does to it. */
  others: readonly MyScheduleEntry[];
  orgTimeZone: string;
  onDecline: (reason: string | undefined, blockDay: string | undefined) => void;
  fromMenu?: OpenedFromMenu;
}) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const reasonId = useId();
  useOpenedFromMenu(fromMenu?.opener, setOpen);
  const blocking = alsoBlock ? blockDay : null;
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      {fromMenu === undefined ? (
        <ResponsivePopoverTrigger
          render={
            <Button variant="ghost" size="sm" aria-label={`Decline ${label}`} />
          }
        >
          Decline
        </ResponsivePopoverTrigger>
      ) : null}
      <ResponsivePopoverContent
        align="end"
        anchor={fromMenu?.anchor}
        title={`Decline ${entry.serviceTypeName}`}
      >
        <form
          className="flex flex-col gap-3 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            setOpen(false);
            onDecline(reason.trim() || undefined, blocking ?? undefined);
          }}
        >
          <label
            htmlFor={reasonId}
            className="label-inset-field text-sm font-medium"
          >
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
          {blockDay === null ? null : (
            <Label className="min-h-8 pointer-coarse:min-h-11">
              <Checkbox checked={alsoBlock} onCheckedChange={setAlsoBlock} />
              Also block {formatDayKey(blockDay)}
            </Label>
          )}
          {blocking === null ? null : (
            <BlockoutEffects
              spans={[{ startDay: blocking, endDay: blocking }]}
              entries={others}
              orgTimeZone={orgTimeZone}
            />
          )}
          <p className="text-muted-foreground text-sm">
            Only your leader can add you back.
          </p>
          {canAnswerByTime ? (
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

/** Everything but the answer to a request: rarely needed, so one button holds it. */
const MoreMenu = ({
  label,
  isPending,
  onSeparate,
  onDecline,
  button,
}: {
  label: string;
  isPending: boolean;
  /** Gives each position its own row; null with one position. */
  onSeparate: (() => void) | null;
  /** Opens the question; null when the row has its own Decline button. */
  onDecline: (() => void) | null;
  button: RefObject<HTMLButtonElement | null>;
}) =>
  onSeparate === null && onDecline === null ? null : (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={button}
            variant="ghost"
            size="icon-sm"
            className="-mr-2 max-sm:order-last pointer-coarse:mr-0"
            aria-label={`More for ${label}`}
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {onDecline === null ? null : (
          <DropdownMenuItem onClick={onDecline}>Decline</DropdownMenuItem>
        )}
        {onSeparate === null ? null : (
          <DropdownMenuItem onClick={onSeparate}>
            {isPending ? "Answer separately" : "Decline separately"}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

const ChangedTime = ({ children }: { children: string }) => (
  <span className="text-status-scheduled block">{children}</span>
);

/**
 * The plan's own times, with what changed since the person last looked. Planning Center lists
 * them per plan, so each row reads its own once it is on screen.
 */
const useRowTimes = (
  { serviceTypeId, planId, serviceTimes }: MyScheduleEntry,
  otherTimeIds: readonly string[]
) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLLIElement>();
  const { data: times, isError } = useQuery({
    ...createPlanTimesQueryOptions(serviceTypeId, planId),
    enabled: beenOnScreen,
  });
  const seen = useSeenTimes(planId, times, {
    shown: beenOnScreen,
    own: { serviceTimes, otherTimeIds },
  });
  return { ref, times, isError, seen };
};

/** When the person rehearses, and which of their times changed since they last looked. */
const PlanTimes = ({
  service,
  timeIds,
  orgTimeZone,
  times,
  isError,
  seen,
}: Omit<ReturnType<typeof useRowTimes>, "ref"> & {
  service: MyScheduleEntry;
  /** Their rehearsals and other times besides the services. */
  timeIds: readonly string[];
  orgTimeZone: string;
}) => (
  <span className="text-muted-foreground block">
    {serviceTimeNotes(seen, orgTimeZone).map(({ id, text }) => (
      <ChangedTime key={id}>{text}</ChangedTime>
    ))}
    {times === undefined
      ? timeIds.map((id) => (
          <span key={id} className="flex h-lh items-center">
            {isError ? (
              "Couldn’t load a rehearsal time"
            ) : (
              <Skeleton variant="text" className="h-3 w-44" />
            )}
          </span>
        ))
      : rehearsalLines(service, timeIds, times, orgTimeZone).map(
          ({ id, text }) => {
            const change = timeChangeNote(seen[id], orgTimeZone);
            return (
              <span key={id} className="block">
                {text}
                {change === null ? null : <ChangedTime>{change}</ChangedTime>}
              </span>
            );
          }
        )}
    {removedTimeNotes(seen, orgTimeZone, ({ isTheirs }) => isTheirs).map(
      ({ id, text }) => (
        <ChangedTime key={id}>{text}</ChangedTime>
      )
    )}
  </span>
);

/** One service the person is on or asked to be on, answered in place for every position there. */
export const ScheduleEntryRow = ({
  service: entry,
  positions,
  orgTimeZone,
  note,
  blockDay,
  entries,
  onPoint,
  onSeparate,
}: MyScheduleService<MyScheduleEntry> & {
  orgTimeZone: string;
  /** What else is on that day, when it matters to the answer. */
  note: string | null;
  /** The service's day, null when it is blocked already or that isn't known yet. */
  blockDay: string | null;
  /** The person's whole schedule. */
  entries: readonly MyScheduleEntry[];
  onPoint: (pointed: boolean) => void;
  /** Gives each position its own row. */
  onSeparate: () => void;
}) => {
  const answerRequest = useAnswerRequest(orgTimeZone);
  const menuButton = useRef<HTMLButtonElement>(null);
  const decline = useRef<PopoverOpener>(null);
  const pending = entry.status === "pending";
  const isJoined = positions.length > 1;
  const positionIds = new Set(positions.map(({ id }) => id));
  const assignments = [
    ...new Set(
      positions.flatMap(({ assignment }) =>
        assignment === "" ? [] : [assignment]
      )
    ),
  ];
  const otherTimeIds = otherTimeIdsOf(positions);
  const { ref, ...rowTimes } = useRowTimes(entry, otherTimeIds);
  const services = currentServiceTimes(entry.serviceTimes, rowTimes.seen)
    // A narrow row wraps between times, never inside one.
    .map((time) => formatTimeOfDay(time, orgTimeZone).replace(" ", "\u00A0"))
    .join(", ");
  const details = isJoined
    ? [...assignments, services]
    : [[...assignments, services].filter((part) => part !== "").join(" · ")];
  const label = [entry.serviceTypeName, ...assignments].join(", ");
  return (
    <li
      ref={ref}
      className={cn(
        "flex items-center gap-x-4 gap-y-2 px-3.5 py-2.5",
        pending && "flex-wrap"
      )}
      onPointerEnter={() => {
        onPoint(true);
      }}
      onPointerLeave={() => {
        onPoint(false);
      }}
    >
      <Link
        {...planWorkspaceLink(entry.serviceTypeId, entry.planId, "brief")}
        className={cn(
          "focus-visible:ring-ring/50 -mx-2 -my-1 flex min-w-0 flex-1 basis-56 items-start gap-4 rounded-lg px-2 py-1 outline-none focus-visible:ring-2 max-sm:flex-col max-sm:gap-0.5",
          pending && "max-sm:basis-full"
        )}
      >
        <span className="text-muted-foreground shrink-0 text-sm tabular-nums sm:w-24">
          {formatCalendarDateLabel(
            entry.sortDate,
            orgTimeZone,
            "weekdayMonthDay"
          )}
        </span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block font-medium">{entry.serviceTypeName}</span>
          {details.map((detail) => (
            <span key={detail} className="text-muted-foreground block">
              {detail}
            </span>
          ))}
          <PlanTimes
            service={entry}
            timeIds={otherTimeIds}
            orgTimeZone={orgTimeZone}
            {...rowTimes}
          />
          {note === null ? null : (
            <span className="text-status-scheduled block">{note}</span>
          )}
        </span>
      </Link>
      <div
        className={cn(
          "flex flex-wrap items-center gap-2 sm:shrink-0",
          pending ? "max-sm:-ml-2 pointer-coarse:ml-0" : "shrink-0"
        )}
      >
        <MoreMenu
          label={label}
          isPending={pending}
          onSeparate={isJoined ? onSeparate : null}
          onDecline={pending ? null : () => decline.current?.open()}
          button={menuButton}
        />
        <DeclinePopover
          entry={entry}
          label={label}
          canAnswerByTime={positions.some(
            (position) => position.canAnswerByTime
          )}
          fromMenu={
            pending ? undefined : { opener: decline, anchor: menuButton }
          }
          blockDay={blockDay}
          others={entries.filter(({ id }) => !positionIds.has(id))}
          orgTimeZone={orgTimeZone}
          onDecline={(reason, alsoBlocked) => {
            answerRequest.mutate({
              positions,
              answer: "decline",
              reason,
              blockDay: alsoBlocked,
            });
          }}
        />
        {pending ? (
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Accept ${label}`}
            onClick={() => {
              answerRequest.mutate({ positions, answer: "accept" });
            }}
          >
            Accept
          </Button>
        ) : null}
      </div>
    </li>
  );
};

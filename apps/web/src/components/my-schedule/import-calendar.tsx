import {
  formatDaySpan,
  isFullyBlocked,
  mergeAwayEvents,
  spanDayCount,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  AwayEvent,
  DaySpan,
} from "@pcobooster/planning-center-models/my-schedule";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { BlockoutEffects } from "@/components/my-schedule/blockout-effects";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { useAddBlockouts } from "@/hooks/use-my-schedule-mutations";

const MAX_REASON_LENGTH = 255;

/** The calendar reader is large and rarely needed, so it loads with the first file. */
const readCalendar = async (
  file: File,
  days: { todayKey: string; orgTimeZone: string }
): Promise<AwayEvent[]> => {
  const { readAwayEvents } = await import("@/lib/calendar-file");
  return readAwayEvents(new Uint8Array(await file.arrayBuffer()), days);
};

interface ImportCalendarProps {
  todayKey: string;
  entries: readonly MyScheduleEntry[];
  blocked: readonly DaySpan[];
  orgTimeZone: string;
}

const ImportForm = ({
  events,
  entries,
  blocked,
  orgTimeZone,
  onClose,
}: Omit<ImportCalendarProps, "todayKey"> & {
  events: readonly AwayEvent[];
  onClose: () => void;
}) => {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
  const [showsNames, setShowsNames] = useState(false);
  const addBlockouts = useAddBlockouts(orgTimeZone);
  const addBlockoutsOnce = useMutateOnce(addBlockouts);
  const rows = events.map((event) => ({
    event,
    isBlocked: isFullyBlocked(event, blocked),
  }));
  const spans = mergeAwayEvents(
    rows.flatMap(({ event, isBlocked }) =>
      !isBlocked && ticked.has(event.id) ? [event] : []
    )
  );
  let days = 0;
  for (const span of spans) {
    days += spanDayCount(span);
  }

  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(submission) => {
        submission.preventDefault();
        if (spans.length > 0) {
          addBlockoutsOnce(
            spans.map(({ startDay, endDay, titles }) => ({
              startDay,
              endDay,
              reason: showsNames
                ? titles.join(", ").slice(0, MAX_REASON_LENGTH).trim()
                : undefined,
            })),
            { onSuccess: onClose }
          );
        }
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>When are you away?</ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain max-md:px-4">
        <ul className="flex flex-col">
          {rows.map(({ event, isBlocked }) => (
            <li key={event.id}>
              <Label className="min-h-11">
                <Checkbox
                  className="mx-1"
                  checked={isBlocked || ticked.has(event.id)}
                  disabled={isBlocked || addBlockouts.isPending}
                  onCheckedChange={(checked) => {
                    const next = new Set(ticked);
                    if (checked) {
                      next.add(event.id);
                    } else {
                      next.delete(event.id);
                    }
                    setTicked(next);
                  }}
                />
                <span className="min-w-0 flex-1 py-2 leading-snug">
                  <span className="block truncate">{event.title}</span>
                  <span className="text-muted-foreground block font-normal">
                    {formatDaySpan(event)}
                  </span>
                </span>
                {isBlocked ? (
                  <span className="text-muted-foreground shrink-0 font-normal">
                    Blocked
                  </span>
                ) : null}
              </Label>
            </li>
          ))}
        </ul>
        <BlockoutEffects
          spans={spans}
          entries={entries}
          orgTimeZone={orgTimeZone}
        />
      </div>
      <Label className="justify-between max-md:mx-4">
        Show event names to your leaders
        <Switch
          size="sm"
          checked={showsNames}
          onCheckedChange={setShowsNames}
        />
      </Label>
      <ResponsiveDialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={spans.length === 0 || addBlockouts.isPending}
        >
          {addBlockouts.isPending ? <Spinner /> : null}
          {days > 1 ? `Block ${days} days` : "Block day"}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};

/** Picks a calendar file, then the events in it that mean the person is away. */
export const ImportCalendar = ({
  disabled,
  todayKey,
  ...props
}: ImportCalendarProps & { disabled: boolean }) => {
  const input = useRef<HTMLInputElement>(null);
  const [imported, setImported] = useState<readonly AwayEvent[] | null>(null);
  const close = () => {
    setImported(null);
  };

  const read = async (file: File) => {
    try {
      const events = await readCalendar(file, {
        todayKey,
        orgTimeZone: props.orgTimeZone,
      });
      if (events.length === 0) {
        toast.info("That calendar has no all-day events in the next year.");
        return;
      }
      setImported(events);
    } catch {
      toast.error("Couldn’t read that file. Choose an .ics calendar file.");
    }
  };

  return (
    <>
      <Input
        ref={input}
        type="file"
        hidden
        aria-label="Calendar file"
        accept=".ics,text/calendar,.zip,application/zip"
        onChange={({ target }) => {
          const file = target.files?.[0];
          if (file !== undefined) {
            void read(file);
          }
          // Choosing the same file again should read it again.
          target.value = "";
        }}
      />
      <Button
        variant="ghost"
        className="flex-1"
        disabled={disabled}
        onClick={() => {
          input.current?.click();
        }}
      >
        Import calendar
      </Button>
      <ResponsiveDialog
        open={imported !== null}
        onOpenChange={(open) => {
          if (!open) {
            close();
          }
        }}
      >
        <ResponsiveDialogContent className="sm:max-w-md">
          {imported === null ? null : (
            <ImportForm events={imported} {...props} onClose={close} />
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
};

import {
  formatDayKey,
  formatMonthKey,
  monthDays,
  monthKeyOf,
  shiftMonth,
  spanBetween,
  spanCoversDay,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  DaySpan,
  MyScheduleStatus,
} from "@pcobooster/planning-center-models/my-schedule";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Panel, PanelBody, PanelHeading } from "@/components/ui/panel";
import { ScheduleCalendarDay } from "@/components/ui/schedule-calendar-day";
import type { ScheduleCalendarDayTone } from "@/components/ui/schedule-calendar-day";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

interface Drag {
  readonly from: string;
  readonly to: string;
}

const dayLabel = (
  dayKey: string,
  status: MyScheduleStatus | undefined,
  blocked: boolean
): string => {
  const parts = [formatDayKey(dayKey)];
  if (status !== undefined) {
    parts.push(status === "confirmed" ? "serving" : "waiting for your answer");
  }
  if (blocked) {
    parts.push("blocked");
  }
  return parts.join(", ");
};

/**
 * One month of the person's services and blocked days. Pick a day, or drag across several with
 * a mouse, to block them.
 */
export const ScheduleCalendar = ({
  month,
  onMonthChange,
  todayKey,
  statusByDay,
  blocked,
  markedDay,
  picked,
  disabled,
  onPick,
  onBlockDays,
  importAction,
}: {
  month: string;
  onMonthChange: (month: string) => void;
  todayKey: string;
  statusByDay: ReadonlyMap<string, MyScheduleStatus>;
  blocked: readonly DaySpan[];
  /** The day of the row under the pointer. */
  markedDay: string | null;
  /** The days being blocked in the dialog. */
  picked: DaySpan | null;
  disabled: boolean;
  onPick: (span: DaySpan) => void;
  onBlockDays: () => void;
  importAction: ReactNode;
}) => {
  const [drag, setDrag] = useState<Drag | null>(null);
  const selection = drag === null ? picked : spanBetween(drag.from, drag.to);

  const dragging = drag !== null;
  // The release may land outside the calendar. A drag back to its first day is a click.
  const finish = useEffectEvent(() => {
    setDrag(null);
    if (drag !== null && drag.from !== drag.to) {
      onPick(spanBetween(drag.from, drag.to));
    }
  });
  const cancel = useEffectEvent(() => {
    setDrag(null);
  });

  useEffect(() => {
    const listeners = new AbortController();
    if (dragging) {
      const { signal } = listeners;
      window.addEventListener("pointerup", finish, { signal });
      window.addEventListener("pointercancel", cancel, { signal });
    }
    return () => {
      listeners.abort();
    };
  }, [dragging]);

  const toneOf = (dayKey: string): ScheduleCalendarDayTone => {
    if (selection !== null && spanCoversDay(selection, dayKey)) {
      return "selected";
    }
    return statusByDay.get(dayKey) ?? "open";
  };

  return (
    <Panel aria-label="Calendar">
      <PanelHeading
        icon={<CalendarDays />}
        title={<span aria-live="polite">{formatMonthKey(month)}</span>}
        action={
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous month"
              disabled={month <= monthKeyOf(todayKey)}
              onClick={() => {
                onMonthChange(shiftMonth(month, -1));
              }}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next month"
              onClick={() => {
                onMonthChange(shiftMonth(month, 1));
              }}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        }
      />
      <PanelBody>
        <div className="flex flex-col gap-2 p-3">
          <div
            aria-hidden
            className="text-muted-foreground grid grid-cols-7 gap-1 text-center text-xs"
          >
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {monthDays(month).map((dayKey, index) => {
              if (dayKey === null) {
                return <span key={`blank-${index}`} aria-hidden />;
              }
              const status = statusByDay.get(dayKey);
              const isBlocked = blocked.some((span) =>
                spanCoversDay(span, dayKey)
              );
              const tone = toneOf(dayKey);
              return (
                <ScheduleCalendarDay
                  key={dayKey}
                  tone={tone}
                  blocked={isBlocked && tone !== "selected"}
                  marked={markedDay === dayKey}
                  disabled={disabled || dayKey < todayKey}
                  aria-label={dayLabel(dayKey, status, isBlocked)}
                  aria-current={dayKey === todayKey ? "date" : undefined}
                  onPointerDown={(event) => {
                    if (event.pointerType === "mouse" && event.button === 0) {
                      setDrag({ from: dayKey, to: dayKey });
                    }
                  }}
                  onPointerEnter={() => {
                    setDrag((current) =>
                      current === null ? null : { ...current, to: dayKey }
                    );
                  }}
                  onClick={() => {
                    onPick({ startDay: dayKey, endDay: dayKey });
                  }}
                >
                  {Number(dayKey.slice(8))}
                </ScheduleCalendarDay>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap gap-1 p-1.5">
          <Button
            variant="ghost"
            className="flex-1"
            disabled={disabled}
            onClick={onBlockDays}
          >
            Block days
          </Button>
          {importAction}
        </div>
      </PanelBody>
    </Panel>
  );
};

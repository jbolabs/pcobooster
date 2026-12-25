import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  formatDuration,
  serviceSlot,
  summarizeOrder,
} from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { likelyServiceLength } from "@pcobooster/planning-center-models/usual-length";

import { NotesMenu } from "@/components/schedule/notes-menu";
import { PrintSetButton } from "@/components/schedule/print-set";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanTimes } from "@/hooks/use-plan-times";
import { usePastRunSheets } from "@/hooks/use-usual-length";
import { currentDate } from "@/lib/clock";

/**
 * The planned length against the time the service has, with what doesn't fit called out while
 * there is still time to cut something.
 */
const PlannedLength = ({
  planned,
  slot,
  isComplete,
}: {
  planned: number;
  slot: number | null;
  /** Every song has a length. Without one, time looks spare that the song will take. */
  isComplete: boolean;
}) => {
  const spare = slot === null ? 0 : slot - planned;
  return (
    <span>
      {formatDuration(planned)} planned
      {spare > 0 && isComplete
        ? `, ${formatDuration(spare) ?? ""} to spare`
        : null}
      {spare < 0 ? (
        <>
          {", "}
          <span className="text-status-declined">
            {formatDuration(-spare)} too long
          </span>
        </>
      ) : null}
    </span>
  );
};

/** What the service will really take, going by the last few. */
const LikelyLength = ({
  items,
  serviceTypeId,
  slot,
}: {
  items: readonly PlanItem[];
  serviceTypeId: string | null;
  slot: number | null;
}) => {
  const past = usePastRunSheets(serviceTypeId, true);
  const likely = past === null ? null : likelyServiceLength(items, past);
  if (likely === null) {
    return null;
  }
  const over = slot === null ? 0 : likely - slot;
  return (
    <span className="max-sm:block">
      <span className="max-sm:hidden">{" · "}</span>
      likely {formatDuration(likely)}
      {over > 0 ? (
        <>
          {", "}
          <span className="text-status-declined">
            {formatDuration(over)} too long
          </span>
        </>
      ) : null}
    </span>
  );
};

/** Over the run sheet: the service's planned and real length, its charts to print, and whose notes show. */
export const RunSheetSummary = ({
  items,
  serviceTypeId,
  planId,
  planDate,
  categories,
  category,
  onChooseCategory,
}: {
  items: readonly PlanItem[];
  serviceTypeId: string | null;
  planId: string | null;
  planDate: Date | null;
  categories: readonly string[];
  category: string | null;
  onChooseCategory: (category: string | null) => void;
}) => {
  const times = usePlanTimes(serviceTypeId, planId);
  const timeZone = useOrganizationTimeZone();
  const canStillChange =
    planDate !== null &&
    formatCalendarDayInTimeZone(planDate, timeZone) >=
      formatCalendarDayInTimeZone(currentDate(), timeZone);
  // Whether it fits only matters while there is time to cut something.
  const { serviceLength: planned, songsWithoutLength } = summarizeOrder(items);
  const slot = canStillChange ? serviceSlot(times.data ?? [], planned) : null;
  const ran = serviceRanLength(items);
  const hasSongs = items.some((item) => item.itemType === "song");
  if (planned === 0 && ran === null && categories.length < 2 && !hasSongs) {
    return null;
  }
  return (
    <div className="mb-2 flex min-h-8 items-center justify-between gap-2 pl-3.5">
      <p className="text-muted-foreground text-sm tabular-nums">
        {planned === 0 ? null : (
          <PlannedLength
            planned={planned}
            slot={slot}
            isComplete={songsWithoutLength === 0}
          />
        )}
        {canStillChange && planned > 0 && ran === null ? (
          <LikelyLength
            items={items}
            serviceTypeId={serviceTypeId}
            slot={slot}
          />
        ) : null}
        {planned === 0 || ran === null ? null : " · "}
        {ran === null ? null : `ran ${formatDuration(ran) ?? ""}`}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        <div className="max-sm:hidden">
          <PrintSetButton items={items} planDate={planDate} />
        </div>
        {categories.length < 2 ? null : (
          <NotesMenu
            categories={categories}
            category={category}
            onChoose={onChooseCategory}
          />
        )}
      </div>
    </div>
  );
};

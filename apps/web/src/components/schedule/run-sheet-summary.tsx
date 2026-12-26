import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  formatDuration,
  formatTimeOfDay,
} from "@pcobooster/planning-center-models/plan-overview";
import { serviceLengths } from "@pcobooster/planning-center-models/service-parts";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import type { Musician } from "@pcobooster/planning-center-models/song-newcomers";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { likelyServiceLength } from "@pcobooster/planning-center-models/usual-length";

import { CopySetListButton } from "@/components/schedule/copy-set-list";
import { NotesMenu } from "@/components/schedule/notes-menu";
import { PrintSetButton } from "@/components/schedule/print-set";
import { NewToEverySongMark } from "@/components/songs/song-newcomers-mark";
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

/** One service's planned length, and what it will likely run or really ran. */
const LengthLine = ({
  length: { time, items, planned, slot, isComplete },
  serviceTypeId,
  canStillChange,
}: {
  length: ServiceLength;
  serviceTypeId: string | null;
  canStillChange: boolean;
}) => {
  const timeZone = useOrganizationTimeZone();
  const ran = serviceRanLength(items);
  if (planned === 0 && ran === null) {
    return null;
  }
  // Whether it fits only matters while there is time to cut something.
  const openSlot = canStillChange ? slot : null;
  return (
    <p className="text-muted-foreground text-sm tabular-nums">
      {time === null ? null : (
        <span className="text-foreground inline-block w-18 font-medium">
          {formatTimeOfDay(time.startsAt, timeZone)}
        </span>
      )}
      {planned === 0 ? null : (
        <PlannedLength
          planned={planned}
          slot={openSlot}
          isComplete={isComplete}
        />
      )}
      {canStillChange && planned > 0 && ran === null ? (
        <LikelyLength
          items={items}
          serviceTypeId={serviceTypeId}
          slot={openSlot}
        />
      ) : null}
      {planned === 0 || ran === null ? null : " · "}
      {ran === null ? null : `ran ${formatDuration(ran) ?? ""}`}
    </p>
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
  newToEverySong,
}: {
  items: readonly PlanItem[];
  serviceTypeId: string | null;
  planId: string | null;
  planDate: Date | null;
  categories: readonly string[];
  category: string | null;
  onChooseCategory: (category: string | null) => void;
  newToEverySong: readonly Musician[];
}) => {
  const times = usePlanTimes(serviceTypeId, planId);
  const timeZone = useOrganizationTimeZone();
  const canStillChange =
    planDate !== null &&
    formatCalendarDayInTimeZone(planDate, timeZone) >=
      formatCalendarDayInTimeZone(currentDate(), timeZone);
  const lengths = serviceLengths(items, times.data ?? []);
  const hasSongs = items.some((item) => item.itemType === "song");
  const hasLength = lengths.some(
    (length) => length.planned > 0 || serviceRanLength(length.items) !== null
  );
  if (!hasLength && categories.length < 2 && !hasSongs) {
    return null;
  }
  return (
    <div className="mb-2 flex min-h-8 items-center justify-between gap-2 pl-3.5">
      <div className="flex flex-col gap-0.5">
        {lengths.map((length) => (
          <LengthLine
            key={length.time?.id ?? "all"}
            length={length}
            serviceTypeId={serviceTypeId}
            canStillChange={canStillChange}
          />
        ))}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <div className="mr-3 empty:hidden max-sm:hidden">
          <NewToEverySongMark people={newToEverySong} />
        </div>
        <CopySetListButton lengths={lengths} planDate={planDate} />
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

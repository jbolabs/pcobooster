import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  formatDuration,
  serviceSlot,
  summarizeOrder,
} from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { ChevronDown } from "lucide-react";

import { PrintSetButton } from "@/components/schedule/print-set";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePlanTimes } from "@/hooks/use-plan-times";

const ALL_NOTES = "";

const NotesMenu = ({
  categories,
  category,
  onChoose,
}: {
  categories: readonly string[];
  category: string | null;
  onChoose: (category: string | null) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant={category === null ? "ghost" : "secondary"}
          size="sm"
          aria-label={
            category === null
              ? "Showing all notes. Show one team's"
              : `Showing ${category} notes. Change`
          }
        />
      }
    >
      {category === null ? "All notes" : `${category} notes`}
      <ChevronDown data-icon="inline-end" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="max-h-96 w-48">
      <DropdownMenuRadioGroup
        value={category ?? ALL_NOTES}
        onValueChange={(value: string) => {
          onChoose(value === ALL_NOTES ? null : value);
        }}
      >
        <DropdownMenuRadioItem closeOnClick value={ALL_NOTES}>
          All notes
        </DropdownMenuRadioItem>
        {categories.map((name) => (
          <DropdownMenuRadioItem key={name} closeOnClick value={name}>
            {name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);

/**
 * The planned length against the time the service has, with what doesn't fit called out while
 * there is still time to cut something.
 */
const PlannedLength = ({
  planned,
  slot,
}: {
  planned: number;
  slot: number | null;
}) => {
  const spare = slot === null ? 0 : slot - planned;
  return (
    <span>
      {formatDuration(planned)} planned
      {spare > 0 ? `, ${formatDuration(spare) ?? ""} to spare` : null}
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
  const planned = summarizeOrder(items).serviceLength;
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
            slot={serviceSlot(times.data ?? [])}
          />
        )}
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

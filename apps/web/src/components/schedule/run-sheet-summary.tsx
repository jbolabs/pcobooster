import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  formatDuration,
  summarizeOrder,
} from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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

/** Over the run sheet: how long the service is planned for and really ran, and whose notes show. */
export const RunSheetSummary = ({
  items,
  categories,
  category,
  onChooseCategory,
}: {
  items: readonly PlanItem[];
  categories: readonly string[];
  category: string | null;
  onChooseCategory: (category: string | null) => void;
}) => {
  const planned = formatDuration(summarizeOrder(items).serviceLength);
  const ran = serviceRanLength(items);
  const lengths = [
    planned === null ? null : `${planned} planned`,
    ran === null ? null : `ran ${formatDuration(ran) ?? ""}`,
  ].filter((part) => part !== null);
  if (lengths.length === 0 && categories.length < 2) {
    return null;
  }
  return (
    <div className="mb-2 flex min-h-8 items-center justify-between gap-2 pl-3.5">
      <p className="text-muted-foreground text-sm tabular-nums">
        {lengths.join(" · ")}
      </p>
      {categories.length < 2 ? null : (
        <NotesMenu
          categories={categories}
          category={category}
          onChoose={onChooseCategory}
        />
      )}
    </div>
  );
};

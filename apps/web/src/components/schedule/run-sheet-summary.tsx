import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  formatDuration,
  summarizeOrder,
} from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { NotesMenu } from "@/components/schedule/notes-menu";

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
    <div className="mb-2 flex min-h-8 items-center justify-between gap-2 pl-8">
      <p className="text-muted-foreground text-xs tabular-nums">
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

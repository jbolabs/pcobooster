import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Printer } from "lucide-react";

import { PrintedPages } from "@/components/printed-pages";
import { SetList, SongSheet } from "@/components/schedule/set-pages";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSetCharts } from "@/hooks/use-set-charts";

/** Prints, or saves as one PDF, the set list and every song's chart in the plan's keys. */
export const PrintSetButton = ({
  items,
  planDate,
}: {
  items: readonly PlanItem[];
  planDate: Date | null;
}) => {
  const enabled = useFeatureEnabled("chordCharts");
  const timeZone = useOrganizationTimeZone();
  const { charts, loading, load, clear } = useSetCharts(items);
  if (!enabled || !items.some((item) => item.song !== null)) {
    return null;
  }
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={loading}
        onClick={() => {
          void load();
        }}
      >
        {loading ? <Spinner /> : <Printer />}
        Print charts
      </Button>
      {charts === null ? null : (
        <PrintedPages onPrinted={clear}>
          <SetList
            title={
              planDate === null
                ? "Set list"
                : `Set list, ${formatCalendarDateLabel(planDate, timeZone, "weekdayMonthDayYear")}`
            }
            charts={charts}
          />
          {charts.map((chart) => (
            <SongSheet key={chart.item.id} {...chart} />
          ))}
        </PrintedPages>
      )}
    </>
  );
};

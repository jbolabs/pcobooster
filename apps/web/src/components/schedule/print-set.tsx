import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { TRANSPOSING_INSTRUMENTS } from "@pcobooster/planning-center-models/practice";
import type { TransposingInstrument } from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { ChevronDown, Printer } from "lucide-react";
import { useState } from "react";

import { PrintedPages } from "@/components/printed-pages";
import { SetList, SongSheet } from "@/components/schedule/set-pages";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSetCharts } from "@/hooks/use-set-charts";
import { INSTRUMENT_NAMES } from "@/lib/practice";

/**
 * Prints, or saves as one PDF, the set list and every song's chart: in one click for the band,
 * in the plan's keys, or from the menu beside it in the keys a B♭ or E♭ instrument reads.
 */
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
  const [instrument, setInstrument] = useState<TransposingInstrument>();
  const print = (target?: TransposingInstrument) => {
    setInstrument(target);
    void load();
  };
  if (!enabled || !items.some((item) => item.song !== null)) {
    return null;
  }
  return (
    <>
      <div className="flex items-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={loading}
          onClick={() => {
            print();
          }}
        >
          {loading ? <Spinner /> : <Printer />}
          Print charts
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="-ml-2"
                disabled={loading}
                aria-label="Print charts for an instrument"
              />
            }
          >
            <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {TRANSPOSING_INSTRUMENTS.map((name) => (
              <DropdownMenuItem
                key={name}
                onClick={() => {
                  print(name);
                }}
              >
                {`For ${INSTRUMENT_NAMES[name]}s`}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {charts === null ? null : (
        <PrintedPages onPrinted={clear}>
          <SetList
            title={
              planDate === null
                ? "Set list"
                : `Set list, ${formatCalendarDateLabel(planDate, timeZone, "weekdayMonthDayYear")}`
            }
            charts={charts}
            instrument={instrument}
          />
          {charts.map((chart) => (
            <SongSheet key={chart.item.id} {...chart} instrument={instrument} />
          ))}
        </PrintedPages>
      )}
    </>
  );
};

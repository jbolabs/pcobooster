import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  INSTRUMENT_NAMES,
  TRANSPOSING_INSTRUMENTS,
} from "@pcobooster/planning-center-models/practice";
import type { TransposingInstrument } from "@pcobooster/planning-center-models/practice";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { ChevronDown, ListMusic } from "@pcobooster/ui/icons";
import { useState } from "react";

import { PrintedPages } from "@/components/printed-pages";
import { useCopySetList } from "@/components/schedule/copy-set-list";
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

/**
 * What a plan's set list becomes: a message for the band, or the list and every song's chart on
 * paper or in one PDF, in the plan's keys or those a B♭ or E♭ instrument reads.
 */
export const SetListMenu = ({
  items,
  lengths,
  planDate,
}: {
  items: readonly PlanItem[];
  /** The plan's services, with what each holds. */
  lengths: readonly ServiceLength[];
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
  const { copied, copy } = useCopySetList({ lengths, planDate });
  const canPrint = enabled && items.some((item) => item.song !== null);
  if (!canPrint && copy === null) {
    return null;
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loading}
            />
          }
        >
          {/* A phone has room for the icon only. */}
          {loading ? <Spinner /> : <ListMusic className="sm:hidden" />}
          <span
            aria-live="polite"
            className={copied ? undefined : "max-sm:sr-only"}
          >
            {copied ? "Copied" : "Set list"}
          </span>
          <ChevronDown data-icon="inline-end" className="max-sm:hidden" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          {copy === null ? null : (
            <DropdownMenuItem onClick={copy}>Copy set list</DropdownMenuItem>
          )}
          {canPrint ? (
            <>
              <DropdownMenuItem
                onClick={() => {
                  print();
                }}
              >
                Print charts
              </DropdownMenuItem>
              {TRANSPOSING_INSTRUMENTS.map((name) => (
                <DropdownMenuItem
                  key={name}
                  onClick={() => {
                    print(name);
                  }}
                >
                  {`Print charts for ${INSTRUMENT_NAMES[name]}s`}
                </DropdownMenuItem>
              ))}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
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

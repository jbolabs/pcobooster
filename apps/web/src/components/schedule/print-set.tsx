import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  chartSections,
  chordsOverWords,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { NO_SONG_PRACTICE } from "@pcobooster/planning-center-models/practice";
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Printer } from "lucide-react";
import { useEffect, useEffectEvent } from "react";
import { createPortal } from "react-dom";

import { PracticeChart } from "@/components/practice/practice-chart";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSetCharts } from "@/hooks/use-set-charts";
import type { SetChart } from "@/hooks/use-set-charts";
import { readSongChart } from "@/lib/practice";

/** Nothing on paper is jumped to. */
const noSectionRef = () => null;

/** "G · 128 bpm · 4/4": what the band needs beside the title. */
const songFacts = (item: PlanItem): string =>
  [
    keyLabelOf(item.key),
    item.arrangement === null ? null : tempoLabel(item.arrangement),
  ]
    .filter((part) => part !== null && part !== "")
    .join(" · ");

const SetList = ({
  title,
  charts,
}: {
  title: string;
  charts: readonly SetChart[];
}) => (
  <section>
    <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
    <ol className="flex flex-col gap-3">
      {charts.map(({ item, arrangement }, index) => (
        <li key={item.id} className="flex items-baseline gap-3">
          <span className="text-muted-foreground w-5 tabular-nums">
            {index + 1}
          </span>
          <span className="font-medium">{item.title}</span>
          <span className="text-muted-foreground text-sm">
            {songFacts(item)}
          </span>
          {arrangement === null ? (
            <span className="text-muted-foreground ml-auto text-sm">
              No chart to print
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  </section>
);

const SongSheet = ({ item, arrangement }: SetChart) => {
  if (arrangement === null) {
    return null;
  }
  const { lines, note } = readSongChart({
    arrangement,
    item,
    song: NO_SONG_PRACTICE,
    mode: "chords",
  });
  return (
    <section className="break-before-page">
      <header className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold">{item.title}</h2>
        <p className="shrink-0 text-sm">{songFacts(item)}</p>
      </header>
      {note === null ? null : <p className="mb-3 text-xs">{note}</p>}
      {item.description.trim() === "" ? null : (
        <p className="mb-3 text-sm whitespace-pre-line">{item.description}</p>
      )}
      <div className="columns-2 gap-10">
        <PracticeChart
          paged
          sections={chartSections(chordsOverWords(lines))}
          textSize="base"
          highlighted={null}
          sectionRef={noSectionRef}
        />
      </div>
    </section>
  );
};

/** The pages, which only paper sees. They print as soon as they are on the page. */
const PrintedSet = ({
  title,
  charts,
  onPrinted,
}: {
  title: string;
  charts: readonly SetChart[];
  onPrinted: () => void;
}) => {
  const handlePrinted = useEffectEvent(onPrinted);
  useEffect(() => {
    const root = document.documentElement;
    // Paper is white, so the pages take the light theme whatever the screen wears.
    const wasDark = root.classList.contains("dark");
    const finish = () => {
      root.classList.toggle("dark", wasDark);
      handlePrinted();
    };
    root.classList.remove("dark");
    window.addEventListener("afterprint", finish, { once: true });
    // A task later, so an effect React mounts twice in development still prints once.
    const printing = window.setTimeout(() => {
      window.print();
    }, 0);
    return () => {
      window.clearTimeout(printing);
      window.removeEventListener("afterprint", finish);
      root.classList.toggle("dark", wasDark);
    };
  }, []);
  return createPortal(
    <div data-print-only className="hidden print:block">
      <SetList title={title} charts={charts} />
      {charts.map((chart) => (
        <SongSheet key={chart.item.id} {...chart} />
      ))}
    </div>,
    document.body
  );
};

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
        <PrintedSet
          title={
            planDate === null
              ? "Set list"
              : `Set list, ${formatCalendarDateLabel(planDate, timeZone, "weekdayMonthDayYear")}`
          }
          charts={charts}
          onPrinted={clear}
        />
      )}
    </>
  );
};

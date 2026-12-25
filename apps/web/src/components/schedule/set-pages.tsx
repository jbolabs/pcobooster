import {
  chartSections,
  chordsOverWords,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { NO_SONG_PRACTICE } from "@pcobooster/planning-center-models/practice";
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { PracticeChart } from "@/components/practice/practice-chart";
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

/** The set in order, with what the band needs beside each title. */
export const SetList = ({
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

/** One song on its own page, in the plan's key. A song with no text chart prints nothing. */
export const SongSheet = ({ item, arrangement }: SetChart) => {
  if (arrangement === null) {
    return null;
  }
  const { lines, note } = readSongChart({
    arrangement,
    item,
    song: NO_SONG_PRACTICE,
    instrument: undefined,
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

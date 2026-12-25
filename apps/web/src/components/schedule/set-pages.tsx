import {
  chartSections,
  chordsOverWords,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { NO_SONG_PRACTICE } from "@pcobooster/planning-center-models/practice";
import type { TransposingInstrument } from "@pcobooster/planning-center-models/practice";
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";

import { PracticeChart } from "@/components/practice/practice-chart";
import type { SetChart } from "@/hooks/use-set-charts";
import {
  INSTRUMENT_NAMES,
  instrumentKeyLabel,
  readSongChart,
} from "@/lib/practice";

/** Nothing on paper is jumped to. */
const noSectionRef = () => null;

/** "G · 128 bpm · 4/4": what the band needs beside the title. A horn's key says it is one. */
const songFacts = (
  { item, arrangement }: SetChart,
  instrument: TransposingInstrument | undefined
): string => {
  const written =
    instrument === undefined
      ? null
      : instrumentKeyLabel(item, arrangement, instrument);
  return [
    keyLabelOf(item.key),
    written === null ? null : `Written ${written}`,
    item.arrangement === null ? null : tempoLabel(item.arrangement),
  ]
    .filter((part) => part !== null && part !== "")
    .join(" · ");
};

/** Whose pages these are, so a horn's don't end up on another stand. */
const PagesFor = ({ instrument }: { instrument: TransposingInstrument }) => (
  <p className="mb-1 text-sm font-semibold">
    {`For ${INSTRUMENT_NAMES[instrument]}s`}
  </p>
);

/** The set in order, with what the band needs beside each title. */
export const SetList = ({
  title,
  charts,
  instrument,
}: {
  title: string;
  charts: readonly SetChart[];
  /** Absent prints in concert pitch, for the band. */
  instrument?: TransposingInstrument;
}) => (
  <section>
    {instrument === undefined ? null : <PagesFor instrument={instrument} />}
    <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
    <ol className="flex flex-col gap-3">
      {charts.map(({ item, arrangement }, index) => (
        <li key={item.id} className="flex items-baseline gap-3">
          <span className="text-muted-foreground w-5 tabular-nums">
            {index + 1}
          </span>
          <span className="font-medium">{item.title}</span>
          <span className="text-muted-foreground text-sm">
            {songFacts({ item, arrangement }, instrument)}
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

/**
 * One song on its own page, in the plan's key or the one an instrument reads it in. A song with
 * no text chart prints nothing.
 */
export const SongSheet = ({
  item,
  arrangement,
  instrument,
}: SetChart & { instrument?: TransposingInstrument }) => {
  if (arrangement === null) {
    return null;
  }
  const { lines, note } = readSongChart({
    arrangement,
    item,
    song: NO_SONG_PRACTICE,
    instrument,
    mode: "chords",
  });
  return (
    <section className="break-before-page">
      {/* Paper repeats a table's head on every sheet, so a long chart's pages can't be mixed up. */}
      <table role="presentation" className="w-full">
        <thead>
          <tr>
            <td className="pb-4">
              {instrument === undefined ? null : (
                <PagesFor instrument={instrument} />
              )}
              <header className="flex items-baseline justify-between gap-4">
                <h2 className="text-xl font-semibold">{item.title}</h2>
                <p className="shrink-0 text-sm">
                  {songFacts({ item, arrangement }, instrument)}
                </p>
              </header>
            </td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              {note === null ? null : <p className="mb-3 text-xs">{note}</p>}
              {item.description.trim() === "" ? null : (
                <p className="mb-3 text-sm whitespace-pre-line">
                  {item.description}
                </p>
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
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  );
};

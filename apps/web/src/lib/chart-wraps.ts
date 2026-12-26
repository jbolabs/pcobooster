import { isChordLine } from "@pcobooster/planning-center-models/chord-chart";

/**
 * Whether a chart's lines may wrap on a narrow screen. Chords written on their own line above
 * the lyrics only line up while neither line wraps; chords in brackets move with their words.
 */
export const chartWraps = (chart: string): boolean => {
  const lines = chart.split("\n");
  return !lines.some((line, index) => {
    const next = lines[index + 1] ?? "";
    return isChordLine(line) && next.trim() !== "" && !isChordLine(next);
  });
};

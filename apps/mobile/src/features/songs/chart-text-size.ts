import { Option, Schema } from "effect";
import { flow } from "effect/Function";

/** The chart's text size, kept on the device: a stand is farther away than a hand. */
export const CHART_TEXT_SIZE_KEY = "chart-text-size";

/** Multiples of the system text size, smallest first. */
export const chartTextSizes = [0.8, 1, 1.25, 1.5, 1.8] as const;

export type ChartTextSize = (typeof chartTextSizes)[number];

const DEFAULT_SIZE: ChartTextSize = 1;

/** A saved size this build still offers, else the default. */
export const decodeChartTextSize = flow(
  Schema.decodeUnknownOption(Schema.Literals(chartTextSizes)),
  Option.getOrElse(() => DEFAULT_SIZE)
);

/** The size one step up or down, or null at the end of the range. */
export const stepChartTextSize = (
  size: ChartTextSize,
  step: "larger" | "smaller"
): ChartTextSize | null => {
  const index = chartTextSizes.indexOf(size);
  return chartTextSizes[index + (step === "larger" ? 1 : -1)] ?? null;
};

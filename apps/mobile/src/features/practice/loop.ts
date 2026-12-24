import { formatPlaybackTime } from "@pcobooster/planning-center-models/practice";
import type { LoopRegion } from "@pcobooster/planning-center-models/practice";

/**
 * Looping a hard part with one button while the recording plays: the first press marks the start,
 * the second marks the end and repeats what was between them, and the third stops repeating.
 */
export type LoopMark =
  | { readonly kind: "off" }
  | { readonly kind: "marking"; readonly start: number }
  | ({ readonly kind: "looping" } & LoopRegion);

export const NO_LOOP: LoopMark = { kind: "off" };

/** A second press sooner than this is a double tap, not a passage. */
const SHORTEST_LOOP_SECONDS = 1;
/** A seek can land just before its target; that is still inside the loop. */
const SEEK_SLACK_SECONDS = 0.3;

export const pressLoop = (mark: LoopMark, time: number): LoopMark => {
  if (mark.kind === "off") {
    return { kind: "marking", start: time };
  }
  if (mark.kind === "looping") {
    return NO_LOOP;
  }
  const start = Math.min(mark.start, time);
  const end = Math.max(mark.start, time);
  return end - start < SHORTEST_LOOP_SECONDS
    ? mark
    : { kind: "looping", start, end };
};

/** Where playback must jump to stay in the loop, or null while it is inside it. */
export const loopSeek = (mark: LoopMark, time: number): number | null =>
  mark.kind === "looping" &&
  (time >= mark.end || time < mark.start - SEEK_SLACK_SECONDS)
    ? mark.start
    : null;

export const loopLabel = (mark: LoopMark): string => {
  if (mark.kind === "off") {
    return "Loop";
  }
  return mark.kind === "marking"
    ? "End Loop"
    : `${formatPlaybackTime(mark.start)} to ${formatPlaybackTime(mark.end)}`;
};

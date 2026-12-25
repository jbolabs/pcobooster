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

/** Whether a press would do something: a passage can't end the moment it starts. */
export const canPressLoop = (mark: LoopMark, time: number): boolean =>
  mark.kind !== "marking" ||
  Math.abs(time - mark.start) >= SHORTEST_LOOP_SECONDS;

export const pressLoop = (mark: LoopMark, time: number): LoopMark => {
  if (mark.kind === "off") {
    return { kind: "marking", start: time };
  }
  if (mark.kind === "looping") {
    return NO_LOOP;
  }
  return canPressLoop(mark, time)
    ? {
        kind: "looping",
        start: Math.min(mark.start, time),
        end: Math.max(mark.start, time),
      }
    : mark;
};

/** Where playback must jump to stay in the loop, or null while it is inside it. */
export const loopSeek = (mark: LoopMark, time: number): number | null =>
  mark.kind === "looping" &&
  (time >= mark.end || time < mark.start - SEEK_SLACK_SECONDS)
    ? mark.start
    : null;

/** The button's words; short, so the recording's name keeps its room. */
export const loopLabel = (mark: LoopMark): string =>
  mark.kind === "marking" ? "End loop" : "Loop";

/** The passage repeating, or null when none is. */
export const loopPassage = (mark: LoopMark): string | null =>
  mark.kind === "looping"
    ? `${formatPlaybackTime(mark.start)} to ${formatPlaybackTime(mark.end)}`
    : null;

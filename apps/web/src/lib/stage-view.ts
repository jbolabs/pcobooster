/** Stage view: how a song's pages lay out, and what a turn does at either end of one. */
import type { ChartTextSize } from "@pcobooster/planning-center-models/practice";

export type TurnDirection = "previous" | "next";

/** The space between columns, and so between pages: `gap-12` in the stage's columns. */
export const STAGE_COLUMN_GAP = 48;

/** The narrowest column that still reads well at each text size. */
const MIN_COLUMN_WIDTH: Record<ChartTextSize, number> = {
  sm: 280,
  base: 320,
  lg: 360,
  xl: 400,
  "2xl": 480,
};

/** As many columns as the width holds at this text size, and never fewer than one. */
export const stageColumns = (width: number, textSize: ChartTextSize): number =>
  Math.max(
    1,
    Math.floor(
      (width + STAGE_COLUMN_GAP) /
        (MIN_COLUMN_WIDTH[textSize] + STAGE_COLUMN_GAP)
    )
  );

/** Pages the columns run to: whatever doesn't fit the screen carries on beside it. */
export const stagePages = (contentWidth: number, width: number): number =>
  width <= 0
    ? 1
    : Math.max(1, Math.ceil((contentWidth - 1) / (width + STAGE_COLUMN_GAP)));

const TURN_KEYS = new Map<string, TurnDirection>([
  // Page-turn pedals send whichever of these they are set to.
  ["ArrowRight", "next"],
  ["ArrowDown", "next"],
  ["PageDown", "next"],
  [" ", "next"],
  ["ArrowLeft", "previous"],
  ["ArrowUp", "previous"],
  ["PageUp", "previous"],
]);

/** The turn a key or a foot pedal asks for. */
export const turnForKey = (key: string): TurnDirection | null =>
  TURN_KEYS.get(key) ?? null;

/** Which page a turn lands on, or that it leaves the song. */
export const turnPage = (
  page: number,
  pages: number,
  direction: TurnDirection
): number | "leave" => {
  const target = direction === "next" ? page + 1 : page - 1;
  return target < 0 || target >= pages ? "leave" : target;
};

const SWIPE_DISTANCE = 40;
const TAP_DISTANCE = 10;
/** The left third of the screen goes back, as in most readers; the rest goes on. */
const BACK_SHARE = 1 / 3;

/** What a finger did to the page: a swipe, or a tap on one side. */
export const turnForPointer = ({
  startX,
  endX,
  startY,
  endY,
  width,
}: {
  readonly startX: number;
  readonly endX: number;
  readonly startY: number;
  readonly endY: number;
  readonly width: number;
}): TurnDirection | null => {
  const across = endX - startX;
  const down = Math.abs(endY - startY);
  if (Math.abs(across) >= SWIPE_DISTANCE && Math.abs(across) > down) {
    return across < 0 ? "next" : "previous";
  }
  if (Math.abs(across) > TAP_DISTANCE || down > TAP_DISTANCE) {
    return null;
  }
  return endX < width * BACK_SHARE ? "previous" : "next";
};

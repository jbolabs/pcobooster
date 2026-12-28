import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import {
  chartSections,
  chordsOverWords,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import type { ChartSection } from "@pcobooster/planning-center-models/chord-chart-lines";
import {
  adjacentStep,
  instrumentKey,
  stepPosition,
  stepTextSize,
} from "@pcobooster/planning-center-models/practice";
import type {
  ChartTextSize,
  SongPractice,
  TransposingInstrument,
} from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { ChevronLeft, ChevronRight, X } from "@pcobooster/ui/icons";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";

import { NoChart } from "@/components/practice/no-chart";
import { PracticeChart } from "@/components/practice/practice-chart";
import {
  PracticeClickButton,
  TextSizeControl,
} from "@/components/practice/practice-controls";
import { PlanFileViewer } from "@/components/schedule/plan-file-viewer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import type { AllPlanFiles } from "@/hooks/use-all-plan-files";
import { useArrangementChart } from "@/hooks/use-arrangement-chart";
import type { ClickControls } from "@/hooks/use-practice-click";
import { useSongPractice } from "@/hooks/use-song-practice";
import { practiceFiles, readSongChart } from "@/lib/practice";
import {
  STAGE_COLUMN_GAP,
  stageColumns,
  stagePages,
  turnForKey,
  turnForPointer,
  turnPage,
} from "@/lib/stage-view";
import type { TurnDirection } from "@/lib/stage-view";

/** Sections aren't jumped to on stage; pages turn instead. */
const noSectionRef = () => null;

/** Only the chart turns on a tap; the header, footer, and a file's own controls don't. */
const isOnChart = (event: PointerEvent<HTMLElement>) =>
  event.target instanceof Element &&
  event.target.closest("[data-stage-chart]") !== null;

/** What a player checks before counting in: the key heard, the capo, and the tempo. */
const cues = (
  item: PlanItem,
  song: SongPractice,
  instrument: TransposingInstrument | undefined
): string => {
  const key = song.key ?? item.key?.startingKey ?? null;
  const sounding = parseKey(key);
  const { arrangement } = item;
  const bpm = arrangement?.bpm ?? null;
  return [
    key,
    sounding === null || instrument === undefined
      ? null
      : `Written ${instrumentKey(sounding, instrument).name}`,
    song.capo === 0 ? null : `Capo ${String(song.capo)}`,
    bpm === null ? null : `${String(bpm)} bpm`,
    arrangement?.meter,
  ]
    .filter((part) => part !== undefined && part !== null && part !== "")
    .join(" · ");
};

/**
 * The chart in columns as tall as the screen. What doesn't fit carries on in columns to the
 * right, which a turn slides into view, so no line is ever cut by the edge of the screen.
 */
const ChartPages = ({
  sections,
  textSize,
  page,
  onPages,
}: {
  sections: readonly ChartSection[];
  textSize: ChartTextSize;
  page: number;
  onPages: (pages: number) => void;
}) => {
  const frame = useRef<HTMLDivElement>(null);
  const columns = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect((): (() => void) | undefined => {
    const element = frame.current;
    if (element === null) {
      return undefined;
    }
    const measure = () => {
      setWidth(element.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);
  // After every render: the text, its size, and the columns all change how far the song runs.
  useLayoutEffect(() => {
    onPages(stagePages(columns.current?.scrollWidth ?? 0, width));
  });
  const layout: CSSProperties & Record<`--stage-${string}`, string> = {
    "--stage-columns": String(stageColumns(width, textSize)),
    "--stage-offset": `${String(-page * (width + STAGE_COLUMN_GAP))}px`,
  };
  return (
    <div ref={frame} className="h-full overflow-hidden">
      <div
        ref={columns}
        className="h-full translate-x-(--stage-offset) columns-(--stage-columns) gap-12 [column-fill:auto]"
        style={layout}
      >
        <PracticeChart
          paged
          sections={sections}
          textSize={textSize}
          highlighted={null}
          sectionRef={noSectionRef}
        />
      </div>
    </div>
  );
};

const StepButton = ({
  direction,
  target,
  onStep,
}: {
  direction: TurnDirection;
  target: PlanItem | null;
  onStep: (item: PlanItem) => void;
}) => {
  if (target === null) {
    return <span />;
  }
  const isNext = direction === "next";
  const key = target.key?.startingKey ?? null;
  return (
    <Button
      variant="ghost"
      className={
        isNext ? "max-w-full justify-self-end" : "max-w-full justify-self-start"
      }
      aria-label={`${isNext ? "Next" : "Previous"} song: ${target.title}`}
      onClick={() => {
        onStep(target);
      }}
    >
      {isNext ? null : <ChevronLeft />}
      <span className="truncate">{target.title}</span>
      {isNext && key !== null ? (
        <span className="text-muted-foreground max-sm:hidden">{key}</span>
      ) : null}
      {isNext ? <ChevronRight /> : null}
    </Button>
  );
};

interface StageViewProps {
  serviceTypeId: string;
  planId: string;
  items: readonly PlanItem[];
  item: PlanItem;
  planFiles: AllPlanFiles;
  click: ClickControls | null;
  onSelect: (item: PlanItem) => void;
}

const StageSong = ({
  serviceTypeId,
  planId,
  items,
  item,
  planFiles,
  click,
  onSelect,
}: StageViewProps) => {
  const { prefs, updatePrefs, song } = useSongPractice(item);
  const { arrangement, loading, failure } = useArrangementChart(item);
  const previous = adjacentStep(items, item, "previous");
  const next = adjacentStep(items, item, "next");
  // Read ahead, so the next song is already here when the set reaches it.
  useArrangementChart(next ?? item);

  const [pages, setPages] = useState(1);
  /** The page last turned to; going back into a song opens it on its last page. */
  const [place, setPlace] = useState({ itemId: item.id, page: 0 });
  const page = place.itemId === item.id ? Math.min(place.page, pages - 1) : 0;
  const pressed = useRef<{ x: number; y: number } | null>(null);

  const sections = useMemo(
    () =>
      arrangement === null
        ? null
        : chartSections(
            chordsOverWords(
              readSongChart({
                arrangement,
                item,
                song,
                instrument: prefs.instrument,
                mode: prefs.mode,
              }).lines
            )
          ),
    [arrangement, item, song, prefs.instrument, prefs.mode]
  );
  const chartFile =
    arrangement === null && !loading
      ? practiceFiles(planFiles.files, item).charts[0]
      : undefined;

  const step = (target: PlanItem, at: number) => {
    setPlace({ itemId: target.id, page: at });
    onSelect(target);
  };
  const turn = (direction: TurnDirection) => {
    const landing = turnPage(page, sections === null ? 1 : pages, direction);
    if (landing !== "leave") {
      setPlace({ itemId: item.id, page: landing });
    } else if (direction === "next" && next !== null) {
      step(next, 0);
    } else if (direction === "previous" && previous !== null) {
      step(previous, Number.POSITIVE_INFINITY);
    }
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const modified =
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
    const direction = modified ? null : turnForKey(event.key);
    // Space still presses a focused button.
    const pressesButton =
      event.key === " " && event.target instanceof HTMLButtonElement;
    if (direction !== null && !pressesButton) {
      event.preventDefault();
      turn(direction);
    }
  };
  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    pressed.current =
      event.isPrimary && event.button === 0 && isOnChart(event)
        ? { x: event.clientX, y: event.clientY }
        : null;
  };
  const handlePointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = pressed.current;
    pressed.current = null;
    if (start === null) {
      return;
    }
    const direction = turnForPointer({
      startX: start.x,
      endX: event.clientX,
      startY: start.y,
      endY: event.clientY,
      width: window.innerWidth,
    });
    if (direction !== null) {
      turn(direction);
    }
  };

  const position = stepPosition(items, item);
  // Files, and charts without a key of their own, stay in concert pitch.
  const canMove = parseKey(arrangement?.chordChartKey) !== null;
  const detail = cues(item, song, canMove ? prefs.instrument : undefined);
  return (
    <DialogContent
      variant="stage"
      showCloseButton={false}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <header className="pt-safe-3 flex shrink-0 items-center gap-3 px-4 pb-3 sm:px-8">
        <div className="flex min-w-0 flex-1 items-baseline gap-3 max-sm:flex-col max-sm:gap-0">
          <DialogTitle className="max-w-full min-w-0">
            <span className="block truncate text-lg font-semibold tracking-tight">
              {item.title}
            </span>
          </DialogTitle>
          <DialogDescription className="shrink-0">
            <span className="tabular-nums">{detail}</span>
          </DialogDescription>
        </div>
        <PracticeClickButton controls={click} />
        {sections === null ? null : (
          <TextSizeControl
            size={prefs.textSize}
            onStep={(by) => {
              setPlace({ itemId: item.id, page });
              updatePrefs((current) => ({
                ...current,
                textSize: stepTextSize(current.textSize, by),
              }));
            }}
          />
        )}
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close stage view"
            />
          }
        >
          <X />
        </DialogClose>
      </header>
      {sections === null ? null : (
        <div
          data-stage-chart
          className="min-h-0 flex-1 touch-none px-4 select-none sm:px-8"
        >
          <ChartPages
            key={item.id}
            sections={sections}
            textSize={prefs.textSize}
            page={page}
            onPages={setPages}
          />
        </div>
      )}
      {chartFile === undefined ? null : (
        <div className="flex min-h-0 flex-1 flex-col">
          <PlanFileViewer
            key={chartFile.id}
            atTop={false}
            serviceTypeId={serviceTypeId}
            planId={planId}
            file={chartFile}
          />
        </div>
      )}
      {sections === null && chartFile === undefined ? (
        <div className="flex flex-1 items-center justify-center">
          {loading || planFiles.loading ? (
            <Spinner aria-label="Loading chart" />
          ) : (
            <NoChart item={item} failure={failure ?? planFiles.failure} />
          )}
        </div>
      ) : null}
      <nav
        aria-label="Songs"
        className="pb-safe-2 grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-2 pt-2 sm:px-6"
      >
        <StepButton
          direction="previous"
          target={previous}
          onStep={(target) => {
            step(target, 0);
          }}
        />
        <p
          aria-live="polite"
          className="text-muted-foreground text-sm tabular-nums"
        >
          {pages > 1 && sections !== null
            ? `Page ${String(page + 1)} of ${String(pages)}`
            : null}
          {(pages === 1 || sections === null) && position !== null
            ? `${String(position.position)} of ${String(position.total)}`
            : null}
        </p>
        <StepButton
          direction="next"
          target={next}
          onStep={(target) => {
            step(target, 0);
          }}
        />
      </nav>
    </DialogContent>
  );
};

/**
 * The whole set, one song at a time, filling the screen for playing from: turn pages with a
 * tap, a swipe, the arrow keys, or a foot pedal, and the last page of a song leads into the
 * next.
 */
export const StageView = ({
  open,
  onOpenChange,
  ...song
}: StageViewProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    {open ? <StageSong {...song} /> : null}
  </Dialog>
);

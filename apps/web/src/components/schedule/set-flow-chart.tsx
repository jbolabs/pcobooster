import type { KeyTransitionLevel } from "@pcobooster/planning-center-models/key-transition-advice";
import type { KeyTransition } from "@pcobooster/planning-center-models/plan-set-insights";
import type { SetFlowSong } from "@pcobooster/planning-center-models/set-flow";
import type { CSSProperties } from "react";

import type { PlanItemRowHandlers } from "@/components/schedule/plan-item-list";
import { HoverLabel } from "@/components/ui/hover-card";
import { Item } from "@/components/ui/item";
import { cn } from "@/lib/utils";

/** The line's drawing box: a hundred units per song, a hundred high, stretched to fit. */
const COLUMN = 100;
const PLOT_HEIGHT = 100;

/** Smooth changes read as plain text; the others match the run sheet's key icon. */
const KEY_TEXT_TONES: Record<KeyTransitionLevel, string> = {
  smooth: "text-foreground",
  "worth-a-look": "text-status-scheduled",
  rough: "text-destructive",
};

type PointStyle = CSSProperties & { "--tempo": string };

const pointX = (index: number) => index * COLUMN + COLUMN / 2;

/** One line per run of songs, broken where a header or a missing tempo interrupts it. */
const tempoLines = (songs: readonly SetFlowSong[]): string[] => {
  const lines: string[][] = [];
  let joined = false;
  for (const [index, song] of songs.entries()) {
    if (song.height === null) {
      joined = false;
      continue;
    }
    const point = `${pointX(index)},${(1 - song.height) * PLOT_HEIGHT}`;
    if (joined && song.continues) {
      lines.at(-1)?.push(point);
    } else {
      lines.push([point]);
    }
    joined = true;
  }
  return lines.flatMap((line) => (line.length > 1 ? [line.join(" ")] : []));
};

const songLabel = (song: SetFlowSong, transition: KeyTransition | undefined) =>
  [
    song.title,
    song.keyLabel === null ? "no key" : `key ${song.keyLabel}`,
    song.bpm === null ? "no tempo" : `${song.bpm} bpm`,
    transition === undefined ? null : transition.description,
  ]
    .filter((part) => part !== null)
    .join(", ");

const SongColumn = ({
  song,
  transition,
  selected,
  handlers,
}: {
  song: SetFlowSong;
  transition: KeyTransition | undefined;
  selected: boolean;
  handlers: Pick<PlanItemRowHandlers, "onOpen">;
}) => {
  const style: PointStyle = { "--tempo": `${(1 - (song.height ?? 0)) * 100}%` };
  return (
    <li className="min-w-0 flex-1">
      <HoverLabel
        label={
          transition === undefined
            ? song.title
            : `${transition.from} → ${transition.to}: ${transition.description}`
        }
        trigger={
          <Item
            size="row"
            variant={selected ? "selected" : "default"}
            render={
              <button
                type="button"
                aria-label={songLabel(song, transition)}
                aria-current={selected ? "true" : undefined}
              />
            }
            onClick={() => {
              handlers.onOpen(song.itemId);
            }}
          />
        }
      >
        <span className="flex w-full min-w-0 flex-col items-center gap-2 pt-2 pb-1">
          <span
            aria-hidden
            className="relative block h-12 w-full"
            style={style}
          >
            {song.height === null ? null : (
              <span className="bg-foreground ring-background absolute top-(--tempo) left-1/2 size-2 -translate-1/2 rounded-full ring-2" />
            )}
          </span>
          <span className="flex max-w-full items-baseline gap-x-1.5 text-xs whitespace-nowrap tabular-nums max-sm:flex-col max-sm:items-center">
            <span
              className={cn(
                "font-medium",
                transition !== undefined && KEY_TEXT_TONES[transition.level]
              )}
            >
              {song.keyLabel ?? "-"}
            </span>
            {song.bpm === null ? null : (
              <span className="text-muted-foreground">{song.bpm}</span>
            )}
          </span>
          <span className="text-muted-foreground w-full truncate text-center text-xs max-sm:hidden">
            {song.title}
          </span>
        </span>
      </HoverLabel>
    </li>
  );
};

/**
 * The set at a glance: a line for its tempos, with each song's key and tempo under it. A key
 * that is hard to reach from the song before wears its warning tone. Choosing a song opens it.
 */
export const SetFlowChart = ({
  songs,
  transitions,
  selectedItemId,
  handlers,
}: {
  songs: readonly SetFlowSong[];
  transitions: ReadonlyMap<string, KeyTransition>;
  selectedItemId: string | null;
  handlers: Pick<PlanItemRowHandlers, "onOpen">;
}) => {
  if (songs.length === 0) {
    return null;
  }
  return (
    <section aria-label="Set flow" className="relative mb-4">
      <svg
        aria-hidden
        viewBox={`0 0 ${songs.length * COLUMN} ${PLOT_HEIGHT}`}
        preserveAspectRatio="none"
        className="text-muted-foreground/60 pointer-events-none absolute inset-x-0 top-3 z-10 h-12 w-full overflow-visible"
      >
        {tempoLines(songs).map((points) => (
          <polyline
            key={points}
            points={points}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <ol className="flex">
        {songs.map((song) => (
          <SongColumn
            key={song.itemId}
            song={song}
            transition={transitions.get(song.itemId)}
            selected={selectedItemId === song.itemId}
            handlers={handlers}
          />
        ))}
      </ol>
    </section>
  );
};

import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { itemLeaders } from "@pcobooster/planning-center-models/item-leaders";
import type { ItemLeader } from "@pcobooster/planning-center-models/item-leaders";
import {
  notesFor,
  ranLength,
} from "@pcobooster/planning-center-models/plan-item-cues";
import type { RunSheetEntry } from "@pcobooster/planning-center-models/plan-item-draft";
import {
  arrangementLabelOf,
  planItemTitle,
} from "@pcobooster/planning-center-models/plan-item-labels";
import { formatDuration } from "@pcobooster/planning-center-models/plan-overview";
import type {
  KeyTransition,
  PlanInsights,
} from "@pcobooster/planning-center-models/plan-set-insights";
import {
  itemChangeNote,
  removedSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type { SeenSongs } from "@pcobooster/planning-center-models/seen-songs";
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";
import type { SongNewcomers } from "@pcobooster/planning-center-models/song-newcomers";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import {
  AlignLeft,
  FileMusic,
  MusicNote,
  Plus,
  Trash,
  Type,
} from "@pcobooster/ui/icons";
import { useMemo, useRef } from "react";
import type { CSSProperties } from "react";

import { ItemLeaders } from "@/components/schedule/item-leaders";
import { KeyTransitionPopover } from "@/components/schedule/key-transition-popover";
import { ItemKey, ItemLength } from "@/components/schedule/plan-item-facts";
import {
  ItemLengthEditor,
  SongKeyPicker,
} from "@/components/schedule/plan-item-inline-editors";
import { TeamNotes } from "@/components/schedule/team-notes";
import { ScreenfulFirst } from "@/components/screenful-first";
import { NewSongMark } from "@/components/songs/new-song-mark";
import { RemovedSongs } from "@/components/songs/removed-songs";
import { SongNewcomersMark } from "@/components/songs/song-newcomers-mark";
import { Button } from "@/components/ui/button";
import { DragHandle } from "@/components/ui/drag-handle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { HoverLabel } from "@/components/ui/hover-card";
import { Item } from "@/components/ui/item";
import { Panel, PanelBody } from "@/components/ui/panel";
import type { IntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useIsReturn } from "@/hooks/use-is-return";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useIsMobile } from "@/hooks/use-mobile";
import { sortableMotion, sortableTransition } from "@/lib/sortable-motion";
import { cn } from "@/lib/utils";

export type PlanInsertKind = "song" | "header" | "item";

/**
 * Row controls stay hidden until the row is hovered, focused, or selected, except on
 * touch screens (no hover) and on the row being dragged.
 */
const revealWithRow = (isDragged: boolean) =>
  !isDragged &&
  "pointer-fine:opacity-0 pointer-fine:group-focus-within/plan-item:opacity-100 pointer-fine:group-hover/plan-item:opacity-100 pointer-fine:group-data-[selected=true]/plan-item:opacity-100";

/** Where an item off the service clock runs; nothing for items during it. */
const OFF_CLOCK_LABELS = {
  pre: "before",
  post: "after",
  during: "",
} as const;

const nameForAction = ({ title }: PlanItem) => title || "plan item";

const RecentPlayHint = ({ days }: { days: number }) => (
  <HoverLabel
    label={`Played ${days === 1 ? "the day" : `${days} days`} before this plan`}
    trigger={
      <span className="text-muted-foreground pointer-events-auto inline-flex shrink-0 items-center gap-1 text-xs" />
    }
  >
    {days < 7 ? `${days}d ago` : `${Math.round(days / 7)}w ago`}
  </HoverLabel>
);

/** How many rows are being dragged with this one. */
const RowsAlong = ({ count = 0 }: { count: number | undefined }) =>
  count === 0 ? null : (
    <span className="text-muted-foreground font-normal tabular-nums">
      {` +${count}`}
    </span>
  );

const HeaderRowContent = ({
  title,
  rowsAlong,
  sectionLength,
}: {
  title: string;
  rowsAlong: number | undefined;
  sectionLength: number | null;
}) => {
  const lengthLabel =
    sectionLength === null ? null : formatDuration(sectionLength);
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="min-w-0 flex-1 text-sm font-semibold tracking-tight max-sm:line-clamp-2 sm:truncate">
        {title}
        <RowsAlong count={rowsAlong} />
      </span>
      {lengthLabel === null ? null : (
        <span className="text-muted-foreground text-sm tabular-nums">
          {lengthLabel}
        </span>
      )}
    </span>
  );
};

/** A key change worth fixing, spelled out under the title with ideas for it. */
const HardKeyChange = ({
  item,
  transition,
  serviceTypeId,
  handlers,
}: {
  item: PlanItem;
  transition: KeyTransition | null;
  serviceTypeId: string | null;
  handlers: PlanItemRowHandlers;
}) =>
  transition === null || transition.level === "smooth" ? null : (
    <span className="pointer-events-auto -ml-2 self-start pointer-coarse:-ml-3">
      <KeyTransitionPopover
        labeled
        transition={transition}
        edits={{
          serviceTypeId,
          songId: item.song?.id ?? null,
          notes: item.description,
          onChangeKey: (chosenArrangement, key) => {
            handlers.onChangeKey(item, chosenArrangement, key);
          },
          onAddNote: (note) => {
            handlers.onAddNote(item, note);
          },
        }}
      />
    </span>
  );

/** What stands out about a song's past: sung lately, never sung, or new to part of the team. */
const songHints = ({
  title,
  recentPlayDays,
  isNew,
  newcomers,
}: {
  title: string;
  recentPlayDays: number | null;
  isNew: boolean;
  newcomers: SongNewcomers | undefined;
}) =>
  [
    isNew ? <NewSongMark key="new" /> : null,
    newcomers === undefined ? null : (
      <SongNewcomersMark key="newcomers" title={title} newcomers={newcomers} />
    ),
    recentPlayDays === null ? null : (
      <RecentPlayHint key="recent" days={recentPlayDays} />
    ),
  ].filter((hint) => hint !== null);

const ItemRowContent = ({
  item,
  title,
  rowsAlong,
  isWarmUp,
  transition,
  recentPlayDays,
  isNew,
  newcomers,
  change,
  leaders,
  serviceTypeId,
  noteCategory,
  canEdit,
  handlers,
}: {
  item: PlanItem;
  title: string;
  rowsAlong: number | undefined;
  isWarmUp: boolean;
  transition: KeyTransition | null;
  recentPlayDays: number | null;
  isNew: boolean;
  newcomers?: SongNewcomers;
  change: string | null;
  leaders: readonly ItemLeader[];
  serviceTypeId: string | null;
  noteCategory: string | null;
  canEdit: boolean;
  handlers: PlanItemRowHandlers;
}) => {
  const tempo = item.arrangement === null ? "" : tempoLabel(item.arrangement);
  const arrangement = [arrangementLabelOf(item), tempo]
    .filter((part) => part !== "")
    .join(" · ");
  const hints = songHints({ title, recentPlayDays, isNew, newcomers });
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      {/* One line tall enough for the key, so the length and grip can center on it too. */}
      <span className="flex min-h-7 min-w-0 items-center gap-4 @max-[15rem]/plan-item:flex-col @max-[15rem]/plan-item:items-start @max-[15rem]/plan-item:gap-1 pointer-coarse:min-h-8">
        <span className="flex min-w-0 flex-1 items-baseline gap-2 text-sm">
          <span className="min-w-0 font-medium max-sm:line-clamp-2 sm:truncate @max-[15rem]/plan-item:line-clamp-3">
            {title}
            <RowsAlong count={rowsAlong} />
          </span>
          <ItemLeaders
            leaders={leaders}
            className="text-muted-foreground max-w-1/2 shrink-0 truncate @max-5xl/plan-item:hidden"
          />
        </span>
        {item.itemType === "song" ? (
          <>
            <span className="flex w-24 shrink-0 flex-wrap items-center gap-x-2.5 @max-3xl/plan-item:hidden @4xl/plan-item:w-40">
              {hints}
            </span>
            <span className="text-muted-foreground w-40 shrink-0 truncate text-sm tabular-nums @max-3xl/plan-item:hidden @4xl/plan-item:w-64">
              {arrangement}
            </span>
            <span className="pointer-events-auto flex min-w-16 shrink-0 justify-end @max-[21rem]/plan-item:min-w-0 @max-[15rem]/plan-item:justify-start @3xl/plan-item:min-w-24">
              {canEdit ? (
                <SongKeyPicker
                  item={item}
                  isNeeded={!isWarmUp}
                  serviceTypeId={serviceTypeId}
                  transition={transition}
                  onChange={(chosenArrangement, key) => {
                    handlers.onChangeKey(item, chosenArrangement, key);
                  }}
                  onAddNote={(note) => {
                    handlers.onAddNote(item, note);
                  }}
                />
              ) : (
                <ItemKey item={item} />
              )}
            </span>
          </>
        ) : null}
      </span>
      {tempo === "" && hints.length === 0 && leaders.length === 0 ? null : (
        <span
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5",
            leaders.length === 0
              ? "@3xl/plan-item:hidden"
              : "@5xl/plan-item:hidden"
          )}
        >
          <ItemLeaders
            leaders={leaders}
            className="text-xs @max-md/plan-item:basis-full"
          />
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 @3xl/plan-item:hidden">
            {tempo === "" ? null : (
              <span className="text-muted-foreground text-xs">{tempo}</span>
            )}
            {hints}
          </span>
        </span>
      )}
      {change === null ? null : (
        <span className="text-status-scheduled text-xs">{change}</span>
      )}
      {canEdit ? (
        <HardKeyChange
          item={item}
          transition={transition}
          serviceTypeId={serviceTypeId}
          handlers={handlers}
        />
      ) : null}
      {item.description ? (
        <span className="text-muted-foreground line-clamp-4 text-xs whitespace-pre-line">
          {item.description}
        </span>
      ) : null}
      <TeamNotes notes={notesFor(item, noteCategory)} />
    </span>
  );
};

export interface PlanItemRowHandlers {
  /** Select the row and show its details. */
  onOpen: (itemId: string) => void;
  /** Select every row from the selected one to this one. */
  onExtend: (itemId: string) => void;
  onRemove: (itemId: string) => void;
  onMove: (itemId: string, offset: -1 | 1) => void;
  onInsert: (kind: PlanInsertKind, afterItemId: string) => void;
  onChangeKey: (
    item: PlanItem,
    arrangement: ArrangementOption,
    key: KeyOption
  ) => void;
  onChangeLength: (item: PlanItem, length: number | null) => void;
  /** Adds a line to the item's notes, such as a key change idea. */
  onAddNote: (item: PlanItem, note: string) => void;
  onInvalidLength: (message: string) => void;
}

interface PlanItemRowProps {
  item: PlanItem;
  entry: RunSheetEntry | undefined;
  transition: KeyTransition | null;
  recentPlayDays: number | null;
  isNew: boolean;
  /** Who hasn't been on a plan with the song in the past year. */
  newcomers?: SongNewcomers;
  /** "Now in A, was G", when someone else changed the song since the person last looked. */
  change: string | null;
  /** Who leads it; empty until the plan's team has loaded. */
  leaders: readonly ItemLeader[];
  selected: boolean;
  isBusy: boolean;
  isDragged: boolean;
  /** How many rows go along with one being dragged. */
  rowsAlong?: number;
  serviceTypeId: string | null;
  /** The one team whose notes show; null shows every team's. */
  noteCategory: string | null;
  /** Without it the row only reads: no grip, pickers or delete. */
  canEdit: boolean;
  handlers: PlanItemRowHandlers;
  dragAttributes?: ReturnType<typeof useSortable>["attributes"];
  dragListeners?: ReturnType<typeof useSortable>["listeners"];
  /** Where the row is, such as "3 of 11". */
  place?: string;
  intentProps?: IntentPrefetchProps;
}

const rowSurfaceClassName = (
  isHeader: boolean,
  highlighted: boolean
): string => {
  if (highlighted) {
    return "bg-status-info/10";
  }
  return isHeader ? "bg-muted/40 hover:bg-muted" : "hover:bg-muted/50";
};

/** A row without controls keeps the space they left at its edges. */
const readPadding = (isHeader: boolean) => (isHeader ? "px-3.5" : "pr-1.5");

/**
 * One run sheet row, laid out like Planning Center's order (grip, length, title and
 * notes) with the key, length, and start time editable in place. The whole row is one
 * button that opens the item; its controls sit above that button.
 */
export const PlanItemRow = ({
  item,
  entry,
  transition,
  recentPlayDays,
  isNew,
  newcomers,
  change,
  leaders,
  selected,
  isBusy,
  isDragged,
  rowsAlong,
  serviceTypeId,
  noteCategory,
  canEdit,
  handlers,
  dragAttributes,
  dragListeners,
  place,
  intentProps,
}: PlanItemRowProps) => {
  const isHeader = item.itemType === "header";
  const itemActionLabel = nameForAction(item);
  const displayTitle = planItemTitle(item);
  const ran = ranLength(item);
  const timingLabels = [
    OFF_CLOCK_LABELS[item.servicePosition],
    ran === null ? "" : `ran ${formatDuration(ran) ?? "0:00"}`,
  ].filter((label) => label !== "");

  return (
    <div
      aria-busy={isBusy}
      data-plan-item-id={item.id}
      data-selected={selected}
      className={cn(
        "group/plan-item stale-while-busy has-[[data-slot=item]:focus-visible]:ring-ring/50 @container/plan-item relative flex w-full items-stretch has-[[data-slot=item]:focus-visible]:ring-2 has-[[data-slot=item]:focus-visible]:ring-inset",
        isHeader ? "min-h-10" : "min-h-12",
        rowSurfaceClassName(isHeader, isDragged || selected)
      )}
    >
      <Item
        variant="plain"
        size="xs"
        // Scrolled to, a row stops clear of the page's header and the toolbar.
        className="absolute inset-0 scroll-my-28"
        render={
          <button
            type="button"
            aria-label={`Open ${displayTitle}`}
            aria-current={selected ? "true" : undefined}
          />
        }
        {...intentProps}
        onMouseDown={(event) => {
          if (event.shiftKey) {
            // The browser would select the text in between.
            event.preventDefault();
          }
        }}
        onClick={(event) => {
          if (event.shiftKey && canEdit) {
            handlers.onExtend(item.id);
            return;
          }
          handlers.onOpen(item.id);
        }}
      />
      {canEdit ? (
        <div
          className={cn(
            "relative flex shrink-0",
            !isHeader && "h-12 self-start"
          )}
        >
          <DragHandle
            {...dragAttributes}
            {...dragListeners}
            size="sm"
            disabled={isBusy}
            aria-label={
              place === undefined
                ? `Reorder ${itemActionLabel}`
                : `Reorder ${itemActionLabel}, ${place}`
            }
            onMove={(offset) => {
              handlers.onMove(item.id, offset);
            }}
          />
        </div>
      ) : null}
      {isHeader ? null : (
        <div className="relative flex w-19 shrink-0 flex-col items-start py-2.5 pointer-coarse:py-2">
          <span className="flex min-h-7 items-center pointer-coarse:min-h-8">
            {canEdit ? (
              <ItemLengthEditor
                item={item}
                onChange={(length) => {
                  handlers.onChangeLength(item, length);
                }}
                onInvalid={(message) => {
                  handlers.onInvalidLength(message);
                }}
              />
            ) : (
              <ItemLength item={item} />
            )}
          </span>
          {timingLabels.map((label) => (
            <span
              key={label}
              className={cn(
                "text-muted-foreground pointer-events-none text-xs leading-tight whitespace-nowrap tabular-nums",
                canEdit ? "pl-2 pointer-coarse:pl-3" : "pl-3.5"
              )}
            >
              {label}
            </span>
          ))}
        </div>
      )}
      <div
        className={cn(
          "pointer-events-none relative flex min-w-0 flex-1 flex-col justify-center gap-1 py-2.5 pr-2 pointer-coarse:py-2",
          !canEdit && readPadding(isHeader)
        )}
      >
        {isHeader ? (
          <HeaderRowContent
            title={displayTitle}
            rowsAlong={rowsAlong}
            sectionLength={entry?.sectionLength ?? null}
          />
        ) : (
          <ItemRowContent
            item={item}
            title={displayTitle}
            rowsAlong={rowsAlong}
            isWarmUp={entry?.isWarmUp ?? false}
            transition={transition}
            recentPlayDays={recentPlayDays}
            isNew={isNew}
            newcomers={newcomers}
            change={change}
            leaders={leaders}
            serviceTypeId={serviceTypeId}
            noteCategory={noteCategory}
            canEdit={canEdit}
            handlers={handlers}
          />
        )}
      </div>
      {canEdit ? (
        <div
          className={cn(
            "relative flex items-center pr-1.5 max-sm:hidden",
            !isHeader && "h-12 self-start",
            revealWithRow(isDragged)
          )}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              handlers.onRemove(item.id);
            }}
            disabled={isBusy}
            aria-label={`Remove ${itemActionLabel}`}
          >
            <Trash className="size-3.5" />
          </Button>
        </div>
      ) : null}
    </div>
  );
};

/** A line under the row that opens an add menu, for putting something exactly here. */
const InsertAfter = ({
  itemTitle,
  onInsert,
}: {
  itemTitle: string;
  onInsert: (kind: PlanInsertKind) => void;
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Where the pointer pressed the strip, so the menu opens there; the plus otherwise.
  const pressedX = useRef<number | null>(null);
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => {
        const strip = triggerRef.current?.getBoundingClientRect();
        const x = pressedX.current ?? strip?.left ?? 0;
        return new DOMRect(x, strip?.top ?? 0, 0, strip?.height ?? 0);
      },
    }),
    []
  );
  return (
    <div className="absolute inset-x-0 -bottom-2 z-10 flex h-4 opacity-0 hover:opacity-100 has-focus-visible:opacity-100 has-data-popup-open:opacity-100 max-sm:hidden">
      <DropdownMenu>
        {/* The whole strip opens the menu; the plus only marks where it is. */}
        <DropdownMenuTrigger
          ref={triggerRef}
          aria-label={`Add after ${itemTitle}`}
          className="group/insert flex flex-1 cursor-pointer items-center"
          onPointerDown={(event) => {
            pressedX.current = event.clientX;
          }}
          onKeyDown={() => {
            pressedX.current = null;
          }}
        >
          <span
            aria-hidden
            className="border-border bg-background text-muted-foreground group-hover/insert:text-foreground flex size-5 shrink-0 items-center justify-center rounded-full border"
          >
            <Plus className="size-3" />
          </span>
          <span
            aria-hidden
            className="bg-primary/40 group-hover/insert:bg-primary/70 ml-1 h-0.5 flex-1 rounded-full"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" anchor={anchor}>
          <DropdownMenuItem
            onClick={() => {
              onInsert("song");
            }}
          >
            <MusicNote />
            Song
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              onInsert("header");
            }}
          >
            <Type />
            Header
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              onInsert("item");
            }}
          >
            <AlignLeft />
            Item
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

interface SortablePlanItemProps extends Omit<
  PlanItemRowProps,
  "dragAttributes" | "dragListeners" | "place" | "isDragged"
> {
  isDragging: boolean;
  /** A pointer can hover between rows to add something there; touch can't. */
  canInsert: boolean;
}

const SortablePlanItem = ({
  item,
  isDragging,
  canInsert,
  ...rowProps
}: SortablePlanItemProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
    index,
    items,
  } = useSortable({
    id: item.id,
    disabled: !rowProps.canEdit,
    transition: sortableTransition,
  });

  const motion = sortableMotion({ transform, transition });
  const style: CSSProperties & {
    "--sortable-transform": string;
    "--sortable-transition": string;
  } = {
    "--sortable-transform": motion.transform,
    "--sortable-transition": motion.transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "sortable-plan-item relative",
        isSortableDragging && "z-20 opacity-0"
      )}
    >
      <PlanItemRow
        item={item}
        {...rowProps}
        isDragged={isDragging || isSortableDragging}
        dragAttributes={attributes}
        dragListeners={listeners}
        place={`${index + 1} of ${items.length}`}
      />
      {canInsert ? (
        <InsertAfter
          itemTitle={item.title || "this item"}
          onInsert={(kind) => {
            rowProps.handlers.onInsert(kind, item.id);
          }}
        />
      ) : null}
    </div>
  );
};

interface PlanItemListProps {
  items: PlanItem[];
  runSheet: ReadonlyMap<string, RunSheetEntry>;
  insights: PlanInsights;
  /** By item id, who the songs are new to. */
  newcomers: ReadonlyMap<string, SongNewcomers>;
  /** The songs with what changed since the person last looked. */
  seenSongs: SeenSongs;
  /** Null until it has loaded. */
  team: readonly TeamPositionGroup[] | null;
  selectedRows: ReadonlySet<string>;
  activeItemId: string | null;
  /** The rows going along with one being dragged, out of the way until it lands. */
  rowsAlong: ReadonlySet<string>;
  pendingItemId: string | null;
  serviceTypeId: string | null;
  noteCategory: string | null;
  canEdit: boolean;
  handlers: PlanItemRowHandlers;
  getItemIntentProps?: (itemId: string) => IntentPrefetchProps;
}

/** More items than any screen shows before scrolling. */
const ITEMS_ON_SCREEN = 20;
const ITEMS_ON_PHONE = 12;

/** The run sheet's rows. The drag context lives in the builder. */
export const PlanItemList = ({
  items,
  runSheet,
  insights,
  newcomers,
  seenSongs,
  team,
  selectedRows,
  activeItemId,
  rowsAlong,
  pendingItemId,
  serviceTypeId,
  noteCategory,
  canEdit,
  handlers,
  getItemIntentProps,
}: PlanItemListProps) => {
  const isReturn = useIsReturn();
  const isMobile = useIsMobile();
  const touchScreen = useMediaQuery("(pointer: coarse)");
  const shown =
    rowsAlong.size === 0 ? items : items.filter(({ id }) => !rowsAlong.has(id));
  return (
    <SortableContext
      items={shown.map((item) => item.id)}
      strategy={verticalListSortingStrategy}
    >
      {/* Sized by the page, not by long titles, so truncation holds. */}
      <Panel className="contain-inline-size">
        <PanelBody>
          <ScreenfulFirst
            items={shown}
            count={isMobile ? ITEMS_ON_PHONE : ITEMS_ON_SCREEN}
            whole={isReturn || selectedRows.size > 0}
          >
            {(item) => (
              <SortablePlanItem
                key={item.id}
                item={item}
                entry={runSheet.get(item.id)}
                transition={insights.transitions.get(item.id) ?? null}
                recentPlayDays={insights.recentPlays.get(item.id) ?? null}
                isNew={insights.newSongs.has(item.id)}
                newcomers={newcomers.get(item.id)}
                change={itemChangeNote(item, seenSongs)}
                leaders={itemLeaders(item, team)}
                selected={selectedRows.has(item.id)}
                isBusy={pendingItemId === item.id}
                isDragging={activeItemId === item.id}
                canInsert={canEdit && !touchScreen}
                serviceTypeId={serviceTypeId}
                noteCategory={noteCategory}
                canEdit={canEdit}
                handlers={handlers}
                intentProps={getItemIntentProps?.(item.id)}
              />
            )}
          </ScreenfulFirst>
          <RemovedSongs
            songs={removedSongs(seenSongs)}
            className="px-3.5 py-2.5"
          />
        </PanelBody>
      </Panel>
    </SortableContext>
  );
};

/** The toolbar under it adds the first song, header, or item. */
export const PlanItemListEmpty = () => (
  <Empty className="min-h-[16rem]">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <FileMusic />
      </EmptyMedia>
      <EmptyTitle>Nothing on this plan yet</EmptyTitle>
    </EmptyHeader>
  </Empty>
);

import { DndContext, DragOverlay } from "@dnd-kit/core";
import { itemLeaders } from "@pcobooster/planning-center-models/item-leaders";
import { appendNote } from "@pcobooster/planning-center-models/key-transition-advice";
import {
  buildDraft,
  buildRunSheet,
} from "@pcobooster/planning-center-models/plan-item-draft";
import type { RunSheetEntry } from "@pcobooster/planning-center-models/plan-item-draft";
import { keyEditOf } from "@pcobooster/planning-center-models/plan-item-edit";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import type { PlanInsertion } from "@pcobooster/planning-center-models/plan-item-order";
import {
  rowsBetween,
  rowsUnder,
} from "@pcobooster/planning-center-models/plan-sections";
import type { PlanInsights } from "@pcobooster/planning-center-models/plan-set-insights";
import { itemChangeNote } from "@pcobooster/planning-center-models/seen-songs";
import type { SeenSongs } from "@pcobooster/planning-center-models/seen-songs";
import {
  previousSongBefore,
  songBeforeItem,
} from "@pcobooster/planning-center-models/song-library";
import { songPlaceInOrder } from "@pcobooster/planning-center-models/song-place";
import type {
  PlanItem,
  SongCatalogEntry,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useEffect, useRef, useState } from "react";
import type { ComponentProps, ReactNode, RefObject } from "react";
import { toast } from "sonner";

import { PageScrollArea } from "@/components/page-shell";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import type { ReadQueryState } from "@/components/query-data-boundary";
import { AddSongs } from "@/components/schedule/add-songs";
import { PlanFileDialog } from "@/components/schedule/plan-file-dialog";
import {
  PlanItemList,
  PlanItemListEmpty,
  PlanItemRow,
} from "@/components/schedule/plan-item-list";
import type { PlanItemRowHandlers } from "@/components/schedule/plan-item-list";
import { PlanItemPane } from "@/components/schedule/plan-item-pane";
import { PlanTabToolbar } from "@/components/schedule/plan-tab-toolbar";
import { RunSheetSummary } from "@/components/schedule/run-sheet-summary";
import { PlanItemListSkeleton } from "@/components/schedule/schedule-skeletons";
import { NewToEverySongMark } from "@/components/songs/song-newcomers-mark";
import { Panel } from "@/components/ui/panel";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import type { ListedSong } from "@/hooks/use-add-songs-to-set";
import { useDismissOnOutsidePress } from "@/hooks/use-dismiss-on-outside-press";
import { useDoubleClickGuard } from "@/hooks/use-double-click-guard";
import { useKeptState } from "@/hooks/use-kept-state";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useNoteCategory } from "@/hooks/use-note-category";
import { usePlanBuilderDrag } from "@/hooks/use-plan-builder-drag";
import { usePlanBuilderHotkeys } from "@/hooks/use-plan-builder-hotkeys";
import { usePlanFileDialog } from "@/hooks/use-plan-file-dialog";
import type { PlanFileDialogControl } from "@/hooks/use-plan-file-dialog";
import {
  isOptimisticItemId,
  usePlanTabController,
} from "@/hooks/use-plan-tab-controller";
import type {
  AddedPlanItemKind,
  RowRange,
} from "@/hooks/use-plan-tab-controller";
import { usePlanTimes } from "@/hooks/use-plan-times";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { useRefusedText } from "@/hooks/use-refused-text";
import { useRevealOnLoad } from "@/hooks/use-reveal-on-load";
import { usePlanInsights } from "@/hooks/use-song-histories";
import { useSongNewcomers, useSongPlayers } from "@/hooks/use-song-newcomers";
import { currentDate } from "@/lib/clock";
import { dragHandleAccessibility } from "@/lib/drag-handle-keys";
import { readFailureOf } from "@/lib/load-failure";
import { songItemsOf } from "@/lib/plan-file-dialog";
import type { SongMove } from "@/lib/plan-history";
import { runQuietly } from "@/lib/run-quietly";
import {
  restrictToVerticalAxis,
  sortableDropAnimation,
} from "@/lib/sortable-motion";
import { cn } from "@/lib/utils";

interface PlanTabProps {
  serviceTypeId: string | null;
  planId: string | null;
  /** The plan's date, for spotting songs sung in the weeks before it. */
  planDate: Date | null;
  /** The plan's team, which names who leads each item. */
  teamPositionsQuery: ReadQueryState<TeamPositionGroup[]>;
}

/** The run sheet only reorders up and down. */
const verticalOnly = [restrictToVerticalAxis];

/**
 * Presses here leave the details open: rows switch them to themselves, and the toolbar
 * adds after the selection. Closing would also slide the toolbar out from under the press.
 */
const KEEPS_DETAILS_OPEN = "[data-plan-item-id], [data-plan-toolbar]";

/** The details slide in beside the run sheet only where there is room for both. */
const WIDE_LAYOUT_QUERY = "(min-width: 1024px)";

/** A run sheet row's focusable surface. */
const rowFocusTarget = (itemId: string) =>
  document
    .querySelector<HTMLElement>(`[data-plan-item-id="${CSS.escape(itemId)}"]`)
    ?.querySelector<HTMLElement>('[data-slot="item"]') ?? null;
/**
 * Runs a reorder urgently, outside a transition, so the new order renders with the drop
 * instead of after it; mutations report their own failures and restore the plan.
 */
const reorderNow = (reorder: Promise<void>) => {
  void (async () => {
    try {
      await reorder;
    } catch {
      // Already reported by the mutation's error toast.
    }
  })();
};

const focusRow = (itemId: string) => {
  requestAnimationFrame(() => {
    const target = rowFocusTarget(itemId);
    target?.scrollIntoView({ block: "nearest" });
    target?.focus({ preventScroll: true });
  });
};

/** Brings a row just added into view, since it can land far from where the page is. */
const useRevealAddedRow = (selectedItem: PlanItem | null) => {
  const addedItemId =
    selectedItem !== null && isOptimisticItemId(selectedItem.id)
      ? selectedItem.id
      : null;
  useEffect(() => {
    if (addedItemId !== null) {
      rowFocusTarget(addedItemId)?.scrollIntoView({ block: "nearest" });
    }
  }, [addedItemId]);
};

const PlanBuilderDragPreview = ({
  itemId,
  rowsAlong,
  items,
  runSheet,
  insights,
  seenSongs,
  team,
  serviceTypeId,
  handlers,
}: {
  itemId: string | null;
  /** The rows going along with it. */
  rowsAlong: ReadonlySet<string>;
  items: readonly PlanItem[];
  runSheet: ReadonlyMap<string, RunSheetEntry>;
  insights: PlanInsights;
  seenSongs: SeenSongs;
  team: readonly TeamPositionGroup[] | null;
  serviceTypeId: string | null;
  handlers: PlanItemRowHandlers;
}) => {
  const { category } = useNoteCategory(items);
  const item = items.find(({ id }) => id === itemId);
  return (
    <DragOverlay zIndex={60} dropAnimation={sortableDropAnimation}>
      {item ? (
        <Panel variant="lifted" className="rotate-[0.2deg]" render={<div />}>
          <PlanItemRow
            item={item}
            entry={runSheet.get(item.id)}
            transition={insights.transitions.get(item.id) ?? null}
            recentPlayDays={insights.recentPlays.get(item.id) ?? null}
            isNew={insights.newSongs.has(item.id)}
            change={itemChangeNote(item, seenSongs)}
            leaders={itemLeaders(item, team)}
            selected={false}
            isBusy={false}
            isDragged
            rowsAlong={rowsAlong.size}
            serviceTypeId={serviceTypeId}
            noteCategory={category}
            canEdit
            handlers={handlers}
          />
        </Panel>
      ) : null}
    </DragOverlay>
  );
};

/** Saves a key or length picked on a row or in the details. */
const inlineEditHandlers = (
  saveItem: (input: PlanItemEdit) => Promise<void>
): Pick<
  PlanItemRowHandlers,
  "onChangeKey" | "onChangeLength" | "onAddNote" | "onInvalidLength"
> => ({
  onChangeKey: (item, arrangement, key) => {
    runQuietly(async () => {
      await saveItem(keyEditOf(item, arrangement, key));
    });
  },
  onChangeLength: (item, length) => {
    runQuietly(async () => {
      await saveItem({
        item,
        draft: buildDraft(item),
        length,
        optimisticArrangement: item.arrangement,
        optimisticKey: item.key,
      });
    });
  },
  onAddNote: (item, note) => {
    runQuietly(async () => {
      await saveItem({
        item,
        draft: {
          ...buildDraft(item),
          description: appendNote(item.description, note),
        },
        length: item.length,
        optimisticArrangement: item.arrangement,
        optimisticKey: item.key,
      });
    });
  },
  onInvalidLength: (message) => {
    toast.error(message);
  },
});

/** The run sheet's selected row, which new songs land after, and any selected with it. */
const useSelectedRow = () => {
  const [selectedItemId, setSelectedItemId] = useKeptState(
    "plan.row",
    () => null
  );
  // Details follow the selection while open; nothing is reserved for them while closed.
  const [detailsOpen, setDetailsOpen] = useKeptState(
    "plan.details",
    () => false
  );
  // A header or item just added, whose title is selected so typing names it.
  const [titleFocusItemId, setTitleFocusItemId] = useState<string | null>(null);
  // Where the selection was stretched to with Shift, from the selected row.
  const [rangeEndId, setRangeEndId] = useState<string | null>(null);
  const select = (itemId: string | null) => {
    setSelectedItemId(itemId);
    setRangeEndId(null);
    setTitleFocusItemId(null);
  };
  return {
    selectedItemId,
    detailsOpen,
    setDetailsOpen,
    titleFocusItemId,
    rangeEndId,
    select,
    handleClear: () => {
      select(null);
    },
    extendTo: (itemId: string) => {
      if (selectedItemId === null) {
        select(itemId);
        return;
      }
      setRangeEndId(itemId);
      setDetailsOpen(false);
    },
    openDetails: (itemId: string) => {
      select(itemId);
      setDetailsOpen(true);
    },
    /** Selects a new row, then follows it to its saved id. */
    showAdded: (
      itemId: string,
      kind: AddedPlanItemKind,
      replacedItemId?: string
    ) => {
      if (replacedItemId === undefined) {
        select(itemId);
      } else if (kind === "song") {
        // Unless something else was selected meanwhile.
        setSelectedItemId((current) =>
          current === replacedItemId ? itemId : current
        );
      } else {
        setSelectedItemId(itemId);
        setTitleFocusItemId(itemId);
        setDetailsOpen(true);
      }
    },
    /** Selects every copy just made, then follows them to their saved ids. */
    showCopies: ({ firstId, lastId }: RowRange, replaced?: RowRange) => {
      const rangeEnd = firstId === lastId ? null : lastId;
      if (replaced === undefined) {
        select(firstId);
        setRangeEndId(rangeEnd);
        // Out of the way of the copies, which are next dragged to their place.
        setDetailsOpen(false);
        return;
      }
      // Unless something else was selected meanwhile.
      setSelectedItemId((current) =>
        current === replaced.firstId ? firstId : current
      );
      setRangeEndId((current) =>
        current === replaced.lastId ? rangeEnd : current
      );
    },
  };
};

/** The row selected first, every selected row in the plan's order, and the last one reached. */
const selectionOf = (
  items: readonly PlanItem[],
  selectedItemId: string | null,
  rangeEndId: string | null
) => {
  const selectedItem = items.find(({ id }) => id === selectedItemId) ?? null;
  const range = rowsBetween(items, selectedItemId, rangeEndId);
  const selectedId = selectedItem?.id ?? null;
  const selectedRows = new Set(
    range.length === 0 && selectedId !== null ? [selectedId] : range
  );
  return {
    selectedItem,
    selectedRows,
    reachedItemId: range.length === 0 ? selectedId : rangeEndId,
    /** What an action on a row acts on: the whole selection when the row is in it. */
    rowsWith: (itemId: string) =>
      selectedRows.has(itemId) ? [...selectedRows] : [itemId],
  };
};

const insertionAfter = (
  itemId: string | undefined
): PlanInsertion | undefined =>
  itemId === undefined ? undefined : { afterItemId: itemId };

/** The item whose details show: the selection once it exists in Planning Center. */
const detailItemOf = (detailsOpen: boolean, selectedItem: PlanItem | null) =>
  detailsOpen && selectedItem !== null && !isOptimisticItemId(selectedItem.id)
    ? selectedItem
    : null;

/** The song dialog, opened to add a song at `songPlace` or to swap one that is there. */
const useSongPicker = (
  controller: ReturnType<typeof usePlanTabController>,
  songPlace: PlanInsertion | undefined
) => {
  const [swapItemId, setSwapItemId] = useState<string | null>(null);
  return {
    swapItemId,
    openSongPicker: (forItemId: string | null = null) => {
      setSwapItemId(forItemId);
      controller.setSongPickerOpen(true);
    },
    chooseSong: (song: SongCatalogEntry, isNew: boolean) => {
      runQuietly(async () => {
        await (swapItemId === null
          ? controller.addSongToPlan(song, isNew, songPlace)
          : controller.swapSong(swapItemId, song, isNew));
      });
    },
    addSongList: (songs: readonly ListedSong[]) => {
      runQuietly(async () => {
        await controller.addSongList(songs, songPlace);
      });
    },
  };
};

/** Takes rows off the plan right away; the toast can bring them back. */
const rowActions = (
  {
    items,
    duplicateItem,
    removeItem,
    moveSong,
  }: Pick<
    ReturnType<typeof usePlanTabController>,
    "items" | "duplicateItem" | "removeItem" | "moveSong"
  >,
  isNewPress: () => boolean,
  rowsWith: (itemId: string) => readonly string[],
  onTakenOff: (itemId: string, neighborId: string | null) => void
) => {
  const takenOff = (itemId: string, along = 0) => {
    const index = items.findIndex(({ id }) => id === itemId);
    const neighbor = items[index + along + 1] ?? items[index - 1];
    onTakenOff(itemId, neighbor?.id ?? null);
  };
  const handleRemove = (itemId: string) => {
    const [first = itemId, ...along] = rowsWith(itemId);
    removeItem(first, along);
    takenOff(first, along.length);
  };
  return {
    handleDuplicate: (itemId: string) => {
      if (isNewPress()) {
        runQuietly(async () => {
          const [first = itemId, ...along] = rowsWith(itemId);
          await duplicateItem(
            first,
            along.length === 0 ? rowsUnder(items, first) : along
          );
        });
      }
    },
    handleRemove,
    handleRemovePress: (itemId: string) => {
      // The next row slides under the pointer, so a double click must not take it too.
      if (isNewPress()) {
        handleRemove(itemId);
      }
    },
    handleMoveSong: (itemId: string, to: SongMove) => {
      moveSong(itemId, to);
      takenOff(itemId);
    },
    /** The rows under a header, to take off with it; null for anything else. */
    sectionAt: (headerId: string) => {
      const rows = rowsUnder(items, headerId);
      return rows.length === 0
        ? null
        : {
            handleRemove: () => {
              removeItem(headerId, rows);
              takenOff(headerId, rows.length);
            },
          };
    },
  };
};

/** The item before another, or null for the first. */
const itemBefore = (
  items: readonly PlanItem[],
  itemId: string
): string | null =>
  items[items.findIndex(({ id }) => id === itemId) - 1]?.id ?? null;

/** Choosing a song for the place it will go, or for one to swap out. */
const PlanAddSongs = ({
  controller,
  items,
  afterItemId,
  swapItemId,
  team,
  ...songs
}: Omit<
  ComponentProps<typeof AddSongs>,
  | "open"
  | "onOpenChange"
  | "pendingSongId"
  | "players"
  | "previousSong"
  | "planSongIds"
  | "swapFor"
> & {
  controller: Pick<
    ReturnType<typeof usePlanTabController>,
    "songPickerOpen" | "setSongPickerOpen" | "pendingSongId"
  >;
  items: readonly PlanItem[];
  afterItemId: string | null;
  /** The item whose song is being swapped; null when adding one. */
  swapItemId: string | null;
  team: ComponentProps<typeof PlanItemList>["team"];
}) => {
  const { serviceTypeId, planId, planDate } = songs;
  const { data: times } = usePlanTimes(serviceTypeId, planId);
  const players = useSongPlayers({
    serviceTypeId,
    planDate,
    items,
    groups: team,
    times,
    afterItemId:
      swapItemId === null ? afterItemId : itemBefore(items, swapItemId),
  });
  return (
    <AddSongs
      {...songs}
      open={controller.songPickerOpen}
      onOpenChange={(open) => {
        controller.setSongPickerOpen(open);
      }}
      pendingSongId={controller.pendingSongId}
      players={players}
      swapFor={items.find(({ id }) => id === swapItemId)?.title}
      previousSong={
        swapItemId === null
          ? previousSongBefore(items, afterItemId)
          : songBeforeItem(items, swapItemId)
      }
      planSongIds={
        new Set(items.flatMap(({ song }) => (song === null ? [] : [song.id])))
      }
    />
  );
};

const PlanRunSheet = ({
  isLoading,
  revealClassName,
  items,
  planId,
  planDate,
  ...listProps
}: Omit<
  ComponentProps<typeof PlanItemList>,
  "items" | "newcomers" | "noteCategory"
> & {
  isLoading: boolean;
  revealClassName: string | undefined;
  items: PlanItem[];
  planId: string | null;
  planDate: Date | null;
}) => {
  const { categories, category, chooseCategory } = useNoteCategory(items);
  const { serviceTypeId, team } = listProps;
  const { data: times } = usePlanTimes(serviceTypeId, planId);
  const newcomers = useSongNewcomers({
    serviceTypeId,
    planDate,
    items,
    groups: team,
    times,
  });
  if (isLoading) {
    return <PlanItemListSkeleton />;
  }
  if (items.length === 0) {
    return <PlanItemListEmpty />;
  }
  return (
    <div className={cn("relative pb-20", revealClassName)}>
      <RunSheetSummary
        items={items}
        serviceTypeId={serviceTypeId}
        planId={planId}
        planDate={planDate}
        categories={categories}
        category={category}
        onChooseCategory={chooseCategory}
        newToEverySong={newcomers.toEverySong}
      />
      <PlanItemList
        items={items}
        newcomers={newcomers.bySong}
        noteCategory={category}
        {...listProps}
      />
      {/* It arrives after the order, so on a phone it goes under what is being read. */}
      <div className="mt-2 pl-3.5 empty:hidden sm:hidden">
        <NewToEverySongMark people={newcomers.toEverySong} />
      </div>
    </div>
  );
};

/**
 * The details beside the run sheet on wide screens. Closing mirrors opening: the run
 * sheet takes the room back at once while the last details fade out over it.
 */
const DetailsAside = ({
  ref,
  pane,
}: {
  ref: RefObject<HTMLElement | null>;
  pane: ReactNode;
}) => {
  const [lastPane, setLastPane] = useState<ReactNode>(pane);
  if (pane !== null && pane !== lastPane) {
    setLastPane(pane);
  }
  const closing = pane === null;
  if (closing && lastPane === null) {
    return null;
  }
  return (
    <aside
      ref={ref}
      aria-label="Details"
      className={cn(
        "flex min-h-0 w-[min(24rem,34vw)] shrink-0 flex-col pb-4 ease-out",
        closing
          ? "animate-out fade-out-0 slide-out-to-right-4 fill-mode-forwards pointer-events-none absolute inset-y-0 right-0 duration-150"
          : "animate-in fade-in-0 slide-in-from-right-4 pointer-events-none duration-200 *:pointer-events-auto motion-reduce:animate-none"
      )}
      onAnimationEnd={(event) => {
        if (closing && event.target === event.currentTarget) {
          setLastPane(null);
        }
      }}
    >
      {closing ? lastPane : pane}
    </aside>
  );
};

/** The details as a sheet, on screens too narrow to slide them in beside the run sheet. */
const DetailsSheet = ({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) => (
  <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
    <ResponsiveDialogContent mobileClassName="max-h-[85svh]">
      <ResponsiveDialogHeader className="sr-only">
        <ResponsiveDialogTitle>Details</ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col px-3 pb-3">{children}</div>
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);

/** Plan hotkeys wait while loading, dragging, or a dialog is up. */
const nothingInTheWay = (blockers: boolean[]) => !blockers.includes(true);

/** Blurs the focused field inside `container`, so it saves before the container unmounts. */
const blurWithin = (container: HTMLElement | null) => {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && container?.contains(focused) === true) {
    focused.blur();
  }
};

const focusFirstControl = (container: HTMLElement | null) => {
  container
    ?.querySelector<HTMLElement>("button, input, textarea, select")
    ?.focus();
};

/** The file dialog over the plan, stepping through its saved songs. */
const PlanFiles = ({
  items,
  serviceTypeId,
  planId,
  dialog,
}: Pick<PlanTabProps, "serviceTypeId" | "planId"> & {
  items: readonly PlanItem[];
  dialog: PlanFileDialogControl;
}) => {
  if (serviceTypeId === null || planId === null) {
    return null;
  }
  const saved = items.filter((item) => !isOptimisticItemId(item.id));
  return (
    <PlanFileDialog
      items={saved}
      songs={songItemsOf(saved)}
      serviceTypeId={serviceTypeId}
      planId={planId}
      state={dialog.state}
      onStateChange={dialog.handleChange}
      finalFocus={dialog.finalFocus}
    />
  );
};

const PlanLoadError = ({ query }: { query: ReadQueryState<PlanItem[]> }) => (
  <QueryDataBoundary query={query} title="Couldn’t load the plan">
    {null}
  </QueryDataBoundary>
);

/**
 * The plan builder: the run sheet, with an opened row's details sliding in beside it.
 * New songs come from the add-song dialog and land after the selected row, or else after the last song.
 */
export const PlanTab = ({
  serviceTypeId,
  planId,
  planDate,
  teamPositionsQuery,
}: PlanTabProps) => {
  const { data: team = null } = teamPositionsQuery;
  const { editPlan: canEdit } = usePlanControls(serviceTypeId);
  const { selectedItemId, detailsOpen, select, setDetailsOpen, ...row } =
    useSelectedRow();
  const paneRef = useRef<HTMLElement>(null);
  const isNewPress = useDoubleClickGuard();
  const isWide = useMediaQuery(WIDE_LAYOUT_QUERY);
  const controller = usePlanTabController({
    serviceTypeId,
    planId,
    onItemAdded: row.showAdded,
    onRowsCopied: row.showCopies,
  });
  const { items, isLoading, planItemsQuery, saveItem } = controller;
  const refused = useRefusedText();
  const initialLoadFailed = readFailureOf([planItemsQuery]) !== null;
  const revealClassName = useRevealOnLoad(isLoading);

  const { selectedItem, selectedRows, reachedItemId, rowsWith } = selectionOf(
    items,
    selectedItemId,
    row.rangeEndId
  );
  useRevealAddedRow(selectedItem);
  const runSheet = buildRunSheet(items);
  const insights = usePlanInsights(items, planDate, canEdit);
  const insertion = insertionAfter([...selectedRows].at(-1));
  const songPlace = insertion ?? songPlaceInOrder(items);

  const handleAddBasic = (kind: "header" | "item", at = insertion) => {
    runQuietly(async () => {
      await controller.createBasicItem(kind, at);
    });
  };
  const { swapItemId, openSongPicker, chooseSong, addSongList } = useSongPicker(
    controller,
    songPlace
  );
  const fileDialog = usePlanFileDialog(select, rowFocusTarget);
  const selectAndFocus = (itemId: string | null) => {
    select(itemId);
    if (itemId !== null) {
      focusRow(itemId);
    }
  };
  const closeDetails = () => {
    blurWithin(paneRef.current);
    setDetailsOpen(false);
    if (selectedItemId !== null) {
      focusRow(selectedItemId);
    }
  };
  const {
    handleDuplicate,
    handleRemove,
    handleRemovePress,
    handleMoveSong,
    sectionAt,
  } = rowActions(controller, isNewPress, rowsWith, (itemId, neighborId) => {
    if (selectedRows.has(itemId)) {
      // Showing the neighbor's details would put its Remove button under a second tap.
      setDetailsOpen(false);
      selectAndFocus(neighborId);
    }
  });

  const drag = usePlanBuilderDrag({
    items,
    selectedWith: (itemId) => rowsWith(itemId).filter((id) => id !== itemId),
    onReorder: (...moved) => {
      reorderNow(controller.reorderItems(...moved));
    },
  });

  const moveItem = (itemId: string, offset: -1 | 1) => {
    reorderNow(controller.moveRows(rowsWith(itemId), offset));
  };

  /** Takes back the last change, or makes it again, and shows the row it was on. */
  const stepHistory = (direction: "undo" | "redo") => {
    const itemId = controller.stepHistory(direction);
    if (itemId !== null) {
      selectAndFocus(itemId);
    }
  };

  usePlanBuilderHotkeys({
    canEdit,
    enabled: nothingInTheWay([
      isLoading,
      initialLoadFailed,
      controller.songPickerOpen,
      drag.activeItemId !== null,
    ]),
    items,
    selectedItemId: reachedItemId,
    onSelect: selectAndFocus,
    onExtend: (itemId) => {
      row.extendTo(itemId);
      focusRow(itemId);
    },
    onMove: (itemId, offset) => {
      moveItem(itemId, offset);
      focusRow(itemId);
    },
    onToggleDetails: (itemId) => {
      row.openDetails(itemId);
      requestAnimationFrame(() => {
        focusFirstControl(paneRef.current);
      });
    },
    onDuplicate: handleDuplicate,
    onRemove: handleRemove,
    onAddSong: () => {
      openSongPicker();
    },
    onAddBasic: handleAddBasic,
    onUndo: () => {
      stepHistory("undo");
    },
    onRedo: () => {
      stepHistory("redo");
    },
    onEscape: () => {
      if (detailsOpen) {
        closeDetails();
        return;
      }
      select(null);
    },
  });

  const handlers: PlanItemRowHandlers = {
    onOpen: (itemId) => {
      // Duplicate closes the details, so a double tap's second half lands on a row.
      if (isNewPress()) {
        row.openDetails(itemId);
      }
    },
    onExtend: row.extendTo,
    onRemove: handleRemovePress,
    onMove: moveItem,
    onInsert: (kind, afterItemId) => {
      select(afterItemId);
      if (kind === "song") {
        openSongPicker();
        return;
      }
      handleAddBasic(kind, { afterItemId });
    },
    ...inlineEditHandlers(saveItem),
  };

  /** What the run sheet and the row being dragged both show. */
  const rows = {
    items,
    rowsAlong: drag.rowsAlong,
    runSheet,
    insights,
    seenSongs: controller.seenSongs,
    team,
    serviceTypeId,
    handlers,
  };

  const detailItem = detailItemOf(detailsOpen, selectedItem);
  const pane =
    detailItem === null ? null : (
      <PlanItemPane
        key={detailItem.id}
        item={detailItem}
        serviceTypeId={serviceTypeId}
        planId={planId}
        planDate={planDate ?? currentDate()}
        previousSong={songBeforeItem(items, detailItem.id)}
        transition={insights.transitions.get(detailItem.id) ?? null}
        teamPositionsQuery={teamPositionsQuery}
        canEdit={canEdit}
        focusTitle={row.titleFocusItemId === detailItem.id}
        onSave={saveItem}
        refused={refused}
        onSetNote={controller.handleSetNote}
        onSetLeader={controller.handleSetLeader}
        onSetOrder={controller.handleSetOrder}
        onChangeKey={(item, arrangement, key) => {
          handlers.onChangeKey(item, arrangement, key);
        }}
        onSwapSong={openSongPicker}
        onMoveSong={handleMoveSong}
        onDuplicate={handleDuplicate}
        onRemove={handleRemove}
        section={sectionAt(detailItem.id)}
        onOpenFile={fileDialog.openFor(detailItem.id)}
        onClose={closeDetails}
        inSheet={!isWide}
        className="max-h-full"
      />
    );
  // Like a sheet: pressing outside the card closes it and clears the selection.
  useDismissOnOutsidePress({
    enabled: isWide && pane !== null,
    ref: paneRef,
    ignoreSelector: KEEPS_DETAILS_OPEN,
    onDismiss: () => {
      blurWithin(paneRef.current);
      setDetailsOpen(false);
      select(null);
    },
  });

  if (initialLoadFailed) {
    return <PlanLoadError query={planItemsQuery} />;
  }

  return (
    <DndContext
      accessibility={dragHandleAccessibility}
      collisionDetection={drag.collisionDetection}
      modifiers={verticalOnly}
      sensors={drag.sensors}
      {...drag.dragHandlers}
    >
      <PlanAddSongs
        controller={controller}
        serviceTypeId={serviceTypeId}
        planId={planId}
        planDate={planDate}
        items={items}
        afterItemId={songPlace?.afterItemId ?? null}
        swapItemId={swapItemId}
        team={team}
        onChooseSong={chooseSong}
        onAddList={addSongList}
      />
      <PlanFiles
        items={items}
        serviceTypeId={serviceTypeId}
        planId={planId}
        dialog={fileDialog}
      />
      {isWide ? null : (
        <DetailsSheet open={pane !== null} onOpenChange={setDetailsOpen}>
          {pane}
        </DetailsSheet>
      )}
      <div className="relative flex h-full min-h-0 gap-6">
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <PageScrollArea contained={isWide && pane !== null}>
            <QueryDataBoundary
              query={planItemsQuery}
              title="Couldn’t refresh the plan"
            >
              <PlanRunSheet
                isLoading={isLoading}
                planId={planId}
                planDate={planDate}
                revealClassName={revealClassName}
                {...rows}
                selectedRows={selectedRows}
                activeItemId={drag.activeItemId}
                pendingItemId={controller.pendingItemId}
                canEdit={canEdit}
                getItemIntentProps={controller.getItemIntentProps}
              />
            </QueryDataBoundary>
          </PageScrollArea>
          {canEdit ? (
            <PlanTabToolbar
              selectedRows={items.filter(({ id }) => selectedRows.has(id))}
              serviceTypeId={serviceTypeId}
              planId={planId}
              onDuplicate={handleDuplicate}
              onRemove={handleRemove}
              onClear={row.handleClear}
              isCreatingBasicItem={controller.isCreatingBasicItem}
              disabled={isLoading}
              canUndo={controller.canUndo}
              onUndo={() => {
                stepHistory("undo");
              }}
              onAddSong={() => {
                openSongPicker();
              }}
              onAddBasic={handleAddBasic}
            />
          ) : null}
        </div>
        {isWide ? <DetailsAside ref={paneRef} pane={pane} /> : null}
      </div>
      <PlanBuilderDragPreview itemId={drag.activeItemId} {...rows} />
    </DndContext>
  );
};

import type {
  SongLibrary,
  SongLibraryEntry,
} from "@pcobooster/contracts/http/songs";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { compactDate } from "@pcobooster/planning-center-models/song-detail";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { Eye, EyeOff, Plus, Search } from "@pcobooster/ui/icons";
import { Link, useNavigate } from "@tanstack/react-router";
import { useDeferredValue, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { LoadErrorPage } from "@/components/load-error";
import { NoResultsNotice } from "@/components/no-results-notice";
import { PageShell } from "@/components/page-shell";
import { AddSongDialog } from "@/components/songs/add-song-dialog";
import { AddSongFromList } from "@/components/songs/add-song-from-list";
import { SongsHeader } from "@/components/songs/songs-header";
import { SongRowsSkeleton } from "@/components/songs/songs-skeletons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { HoverLabel } from "@/components/ui/hover-card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { LoadingBar } from "@/components/ui/loading-bar";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { useBrowserStorage } from "@/hooks/use-browser-storage";
import {
  useCanAddToLibrary,
  useChordChartEditAccess,
} from "@/hooks/use-chord-chart-access";
import { useDoubleClickGuard } from "@/hooks/use-double-click-guard";
import { useHideSong } from "@/hooks/use-hide-song";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useKeptState } from "@/hooks/use-kept-state";
import { useListHotkeys } from "@/hooks/use-list-hotkeys";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePagePrefetch } from "@/hooks/use-page-prefetch";
import { usePlansToAddTo } from "@/hooks/use-plans-to-add-to";
import { useSongLibrary } from "@/hooks/use-song-library";
import { currentDate } from "@/lib/clock";
import { listRowProps, pageSearchProps } from "@/lib/list-navigation";
import {
  RECENT_SONGS_STORAGE_KEY,
  matchRecentSongs,
  parseRecentSongs,
} from "@/lib/recent-songs";
import type { RecentSong } from "@/lib/recent-songs";
import {
  selectSongLibrary,
  songLibraryCutoff,
  songLibraryFilters,
  songLibrarySorts,
} from "@/lib/songs-index";
import type { SongLibraryFilter, SongLibrarySort } from "@/lib/songs-index";
import { cn } from "@/lib/utils";

/** Rows the list renders before "Show more"; libraries run to well over a thousand songs. */
const PAGE_SIZE = 100;
const RECENT_SHOWN = 4;

const countFormat = new Intl.NumberFormat("en-US");

const songs = (count: number) =>
  `${countFormat.format(count)} ${count === 1 ? "song" : "songs"}`;

interface SongRowData {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  /** The latest plan with the song, upcoming ones included; null when it was never on one. */
  readonly lastScheduled: string | null;
  readonly added: string | null;
  /** Songs from this browser's recent list carry no dates. */
  readonly dated: boolean;
}

const toRow = (
  song: SongLibraryEntry,
  now: Date,
  orgTimeZone: string
): SongRowData => ({
  id: song.id,
  title: song.title || "Untitled song",
  author: song.author,
  lastScheduled:
    song.lastScheduledAt === null
      ? null
      : compactDate(song.lastScheduledAt, now, orgTimeZone),
  added:
    song.createdAt === null
      ? null
      : `Added ${formatCalendarDateLabel(song.createdAt, orgTimeZone, "monthYear")}`,
  dated: true,
});

const recentRow = (song: RecentSong): SongRowData => ({
  id: song.id,
  title: song.title,
  author: song.author,
  lastScheduled: null,
  added: null,
  dated: false,
});

const joinDetail = (parts: readonly (string | null)[]) =>
  parts.filter((part) => part !== null && part !== "").join(" · ");

interface HideAction {
  /** Whether the rows are hidden songs, to show again. */
  readonly hidden: boolean;
  readonly onPress: ReturnType<typeof useHideSong>;
}

const HideButton = ({
  row,
  hide: { hidden, onPress },
}: {
  row: SongRowData;
  hide: HideAction;
}) => (
  <HoverLabel
    label={hidden ? "Show in the library" : "Hide"}
    trigger={
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`${hidden ? "Show" : "Hide"} ${row.title}`}
        onClick={() => {
          onPress({ songId: row.id, title: row.title, hidden: !hidden });
        }}
      />
    }
  >
    {hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
  </HoverLabel>
);

/** One button per row: tidying up hides songs, and the library adds them to plans. */
const rowAction = (
  row: SongRowData,
  {
    hide,
    addTo,
    now,
  }: {
    /** Hides the song, or shows a hidden one again; absent outside tidying up. */
    hide: HideAction | undefined;
    /** The service types whose plans the person can add songs to. */
    addTo: readonly ServiceType[];
    now: Date;
  }
): ReactNode => {
  if (hide !== undefined) {
    return <HideButton row={row} hide={hide} />;
  }
  return addTo.length === 0 ? null : (
    <AddSongFromList song={row} serviceTypes={addTo} now={now} />
  );
};

const SongRow = ({
  row,
  action,
  getIntentProps,
}: {
  row: SongRowData;
  /** The row's one button. */
  action: ReactNode;
  getIntentProps: GetIntentPrefetchProps<string>;
}) => {
  const never = row.dated && row.lastScheduled === null;
  const dateLabel = never ? "Never scheduled" : row.lastScheduled;
  return (
    <li className="group/song row-fill hover:before:bg-muted has-[a:active]:before:bg-muted before:ring-ring/50 relative flex items-center has-[a:focus-visible]:before:ring-2">
      <Link
        {...listRowProps}
        to="/songs/$songId"
        params={{ songId: row.id }}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-4 px-3.5 py-2 outline-none"
        {...getIntentProps(row.id)}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {row.title}
          </span>
          {/* Phones have no room for the date column, so the date joins the detail line. */}
          <span className="text-muted-foreground block truncate text-xs sm:hidden">
            {joinDetail([dateLabel, never ? row.added : null, row.author])}
          </span>
        </span>
        <span className="text-muted-foreground w-2/5 truncate text-sm max-sm:hidden">
          {joinDetail([row.author, never ? row.added : null])}
        </span>
        {dateLabel === null ? null : (
          <span
            className={cn(
              "w-32 shrink-0 text-right text-sm tabular-nums max-sm:hidden",
              never ? "text-muted-foreground/70" : "text-muted-foreground"
            )}
          >
            {dateLabel}
          </span>
        )}
      </Link>
      {action === null ? null : (
        <div className="can-hover:opacity-0 can-hover:group-focus-within/song:opacity-100 can-hover:group-hover/song:opacity-100 can-hover:has-aria-expanded:opacity-100 mr-1.5 shrink-0">
          {action}
        </div>
      )}
    </li>
  );
};

const SongRows = ({
  rows,
  hide,
  addTo,
  now,
  getIntentProps,
  label,
  heading,
  remaining = 0,
  onShowMore,
}: {
  rows: readonly SongRowData[];
  hide?: HideAction;
  addTo: readonly ServiceType[];
  now: Date;
  getIntentProps: GetIntentPrefetchProps<string>;
  label: string;
  /** What the list holds, in its header; "Last scheduled" names the date column. */
  heading?: string;
  /** Rows not listed yet. */
  remaining?: number;
  onShowMore?: () => void;
}) => (
  <>
    <Panel className="shrink-0">
      {heading === undefined ? null : (
        <PanelHeader>
          <div className="flex min-w-0 flex-1 items-center gap-4 px-2 text-sm">
            <h2
              className="min-w-0 flex-1 truncate font-semibold tracking-tight tabular-nums"
              aria-live="polite"
            >
              {heading}
            </h2>
            <span
              aria-hidden
              className={cn(
                "text-muted-foreground shrink-0 max-sm:hidden",
                // Clears the buttons at the end of each row.
                (addTo.length > 0 || hide !== undefined) && "mr-9.5"
              )}
            >
              Last scheduled
            </span>
          </div>
        </PanelHeader>
      )}
      <PanelBody render={<ul aria-label={label} />}>
        {rows.map((row) => (
          <SongRow
            key={row.id}
            row={row}
            action={rowAction(row, { hide, addTo, now })}
            getIntentProps={getIntentProps}
          />
        ))}
      </PanelBody>
    </Panel>
    {remaining > 0 ? (
      <Button
        variant="ghost"
        size="sm"
        className="self-center"
        onClick={onShowMore}
      >
        Show {countFormat.format(Math.min(PAGE_SIZE, remaining))} more
      </Button>
    ) : null}
  </>
);

const describeView = ({
  filter,
  listedCount,
  libraryCount,
  neverCount,
  cutoffLabel,
}: {
  filter: SongLibraryFilter;
  listedCount: number;
  libraryCount: number;
  neverCount: number;
  cutoffLabel: string | null;
}): string => {
  if (filter === "never") {
    return `${songs(listedCount)} ${listedCount === 1 ? "has" : "have"} never been scheduled`;
  }
  if (filter === "hidden") {
    return `${songs(listedCount)} hidden`;
  }
  if (cutoffLabel === null) {
    return songs(libraryCount);
  }
  const never =
    neverCount > 0
      ? `, including ${countFormat.format(neverCount)} never scheduled`
      : "";
  return `${countFormat.format(listedCount)} of ${songs(libraryCount)} not used since ${cutoffLabel}${never}`;
};

const noMatchHint = (
  filter: SongLibraryFilter,
  canAdd: boolean
): string | null => {
  if (filter === "all") {
    return canAdd ? "Add it to Planning Center to start its chart." : null;
  }
  return canAdd
    ? "Try All songs, or add it to Planning Center."
    : "Try All songs.";
};

const EMPTY_TITLES: Partial<Record<SongLibraryFilter, string>> = {
  all: "No songs yet",
  hidden: "No hidden songs",
};

const NothingListed = ({
  query,
  filter,
  onAdd,
}: {
  query: string;
  filter: SongLibraryFilter;
  /** Null for someone who can’t add songs. */
  onAdd: (() => void) | null;
}) => {
  if (query !== "") {
    const hint = noMatchHint(filter, onAdd !== null);
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No songs match “{query}”</EmptyTitle>
          <NoResultsNotice />
          {hint === null ? null : <EmptyDescription>{hint}</EmptyDescription>}
        </EmptyHeader>
        {onAdd === null ? null : (
          <EmptyContent>
            <Button onClick={onAdd}>
              <Plus aria-hidden />
              New song
            </Button>
          </EmptyContent>
        )}
      </Empty>
    );
  }
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{EMPTY_TITLES[filter] ?? "Nothing to tidy up"}</EmptyTitle>
        {filter === "hidden" || (filter === "all" && onAdd === null) ? null : (
          <EmptyDescription>
            {filter === "all"
              ? "Add a song to Planning Center to write its chord chart."
              : "Every song has been on a plan in this time."}
          </EmptyDescription>
        )}
      </EmptyHeader>
    </Empty>
  );
};

/** Adding a song; `openAdd` is null for someone who can’t. */
const useAddSong = () => {
  const canAdd = useCanAddToLibrary();
  const [addOpen, setAddOpen] = useState(false);
  const openAdd = canAdd
    ? () => {
        setAddOpen(true);
      }
    : null;
  return { addOpen, setAddOpen, openAdd };
};

/** Search and filters in one row on a desktop, with New song at the end. */
const SongsToolbar = ({
  onAdd,
  children,
}: {
  onAdd: (() => void) | null;
  children: ReactNode;
}) => (
  <div
    className={cn(
      "grid gap-2 max-md:-mt-1",
      onAdd === null
        ? "lg:grid-cols-[20rem_auto_auto]"
        : "grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[20rem_auto_auto_minmax(0,1fr)]"
    )}
  >
    {children}
    {onAdd === null ? null : (
      <Button
        className="max-lg:col-start-2 max-lg:row-start-1 max-md:w-9 lg:justify-self-end max-md:pointer-coarse:w-11"
        onClick={onAdd}
      >
        <Plus aria-hidden />
        <span className="max-md:sr-only">New song</span>
      </Button>
    )}
  </div>
);

/** Songs opened in this browser that the cached library may not have yet, such as new ones. */
const useRecentSongs = () => {
  const [stored] = useBrowserStorage(RECENT_SONGS_STORAGE_KEY);
  return useMemo(() => parseRecentSongs(stored), [stored]);
};

/** What the rows of a view can do to tidy up, for people who can edit songs. */
const useHideAction = (show: SongLibraryFilter): HideAction | undefined => {
  const canEdit = useChordChartEditAccess() === "editor";
  const hideSong = useHideSong();
  const isNewPress = useDoubleClickGuard();
  if (!canEdit || show === "all") {
    return undefined;
  }
  return {
    hidden: show === "hidden",
    onPress: (change) => {
      // The next row slides under the pointer, so a double click must not take it too.
      if (isNewPress()) {
        hideSong(change);
      }
    },
  };
};

const recentlyOpened = (
  recentSongs: readonly RecentSong[],
  library: SongLibrary | undefined
): RecentSong[] => {
  const hiddenIds = new Set((library?.hidden ?? []).map(({ id }) => id));
  return recentSongs
    .filter(({ id }) => !hiddenIds.has(id))
    .slice(0, RECENT_SHOWN);
};

/** How many rows a view lists so far; a new view starts back at the first page. */
const useShownCount = (view: string): [number, () => void] => {
  const [shown, setShown] = useKeptState("songs.shown", () => ({
    view,
    count: PAGE_SIZE,
  }));
  const count = shown.view === view ? shown.count : PAGE_SIZE;
  return [
    count,
    () => {
      setShown({ view, count: count + PAGE_SIZE });
    },
  ];
};

/**
 * The organization's song library: open a song to write its chord chart, or find songs no plan
 * has used in a while to hide.
 */
export const SongsPage = ({
  show,
  sort,
}: {
  show: SongLibraryFilter;
  sort: SongLibrarySort;
}) => {
  useListHotkeys();
  const navigate = useNavigate({ from: "/songs/" });
  const orgTimeZone = useOrganizationTimeZone();
  // Touch screens would open the keyboard over the list; ask the pointer, not the width.
  const touchScreen = useMediaQuery("(pointer: coarse)");
  const [query, setQuery] = useKeptState("songs.search", () => "");
  const { addOpen, setAddOpen, openAdd } = useAddSong();
  const deferredQuery = useDeferredValue(query).trim();
  const { data, error, isPending, isError, isFetching, refetch } =
    useSongLibrary();
  const { getIntentProps: getPageIntentProps } = usePagePrefetch();
  const getIntentProps = (songId: string) =>
    getPageIntentProps({ page: "song", songId });
  const recentSongs = useRecentSongs();
  const addTo = usePlansToAddTo();
  // One "now" per visit keeps the list from reshuffling as the clock moves.
  const now = useMemo(() => currentDate(), []);

  const listed = useMemo(
    () =>
      data === undefined
        ? []
        : selectSongLibrary(
            show === "hidden" ? (data.hidden ?? []) : data.songs,
            { filter: show, sort, query: deferredQuery },
            now
          ),
    [data, deferredQuery, now, show, sort]
  );
  const rows = useMemo(() => {
    const libraryRows = listed.map((song) => toRow(song, now, orgTimeZone));
    if (deferredQuery === "" || show !== "all" || data === undefined) {
      return libraryRows;
    }
    // A song added in the last hour isn't in the cached library yet.
    const libraryIds = new Set(
      [...data.songs, ...(data.hidden ?? [])].map((song) => song.id)
    );
    const justAdded = matchRecentSongs(recentSongs, deferredQuery).flatMap(
      (song) => (libraryIds.has(song.id) ? [] : [recentRow(song)])
    );
    return [...justAdded, ...libraryRows];
  }, [data, deferredQuery, listed, now, orgTimeZone, recentSongs, show]);

  const view = `${show}:${sort}:${deferredQuery}`;
  const [shownCount, showMore] = useShownCount(view);

  const cutoff = songLibraryCutoff(show, now);
  const summary =
    data === undefined || data.songs.length === 0 || deferredQuery !== ""
      ? null
      : describeView({
          filter: show,
          listedCount: listed.length,
          libraryCount: data.songs.length,
          neverCount: listed.filter((song) => song.lastScheduledAt === null)
            .length,
          cutoffLabel:
            cutoff === null
              ? null
              : formatCalendarDateLabel(cutoff, orgTimeZone, "monthDayYear"),
        });
  const tidying = show !== "all";
  const hide = useHideAction(show);
  const recentShown =
    tidying || deferredQuery !== "" ? [] : recentlyOpened(recentSongs, data);

  return (
    <PageShell>
      <SongsHeader view="library" />
      <SongsToolbar onAdd={openAdd}>
        <InputGroup>
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            {...pageSearchProps}
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus={!touchScreen}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            placeholder="Search songs, writers, or themes"
            aria-label="Search songs"
          />
        </InputGroup>
        <div className="col-span-full grid grid-cols-2 gap-2 lg:contents">
          <NativeSelect
            className="w-full"
            aria-label="Which songs"
            value={show}
            onChange={(event) => {
              void navigate({
                search: (current) => ({ ...current, show: event.target.value }),
                replace: true,
              });
            }}
          >
            {songLibraryFilters.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            className="w-full"
            aria-label="Sort songs"
            value={sort}
            disabled={deferredQuery !== ""}
            onChange={(event) => {
              void navigate({
                search: (current) => ({ ...current, sort: event.target.value }),
                replace: true,
              });
            }}
          >
            {songLibrarySorts.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </SongsToolbar>

      <LoadingBar
        active={isFetching && data !== undefined}
        className="-my-1.5"
      />

      {recentShown.length > 0 ? (
        <section className="flex flex-col gap-1.5" aria-label="Recently opened">
          <h2 className="label-inset-card text-sm font-medium">
            Recently opened
          </h2>
          <SongRows
            rows={recentShown.map(recentRow)}
            addTo={addTo}
            now={now}
            getIntentProps={getIntentProps}
            label="Recently opened"
          />
        </section>
      ) : null}

      {data?.truncated === true ? (
        <p className="text-muted-foreground text-xs">
          Planning Center sent the first {countFormat.format(data.songs.length)}{" "}
          visible songs, A to Z, so later titles aren’t listed.
        </p>
      ) : null}

      {isPending ? <SongRowsSkeleton rows={10} /> : null}
      {isError && data === undefined ? (
        <LoadErrorPage
          title="Couldn’t load songs"
          error={error}
          retrying={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : null}
      {data !== undefined && rows.length === 0 ? (
        <NothingListed query={deferredQuery} filter={show} onAdd={openAdd} />
      ) : null}
      {rows.length > 0 ? (
        <SongRows
          rows={rows.slice(0, shownCount)}
          remaining={rows.length - shownCount}
          onShowMore={showMore}
          hide={hide}
          addTo={show === "hidden" ? [] : addTo}
          now={now}
          getIntentProps={getIntentProps}
          label={deferredQuery === "" ? "Songs" : "Matching songs"}
          heading={summary ?? songs(rows.length)}
        />
      ) : null}

      <AddSongDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        initialTitle={deferredQuery}
      />
    </PageShell>
  );
};

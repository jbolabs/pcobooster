import { isQueryFresh, speculativeQuery } from "@pcobooster/client/query";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  formatCompactAgo,
  songPreviewFacts,
} from "@pcobooster/planning-center-models/song-library";
import type { PreviousSong } from "@pcobooster/planning-center-models/song-library";
import { parseSongList } from "@pcobooster/planning-center-models/song-list-text";
import type { WrittenSong } from "@pcobooster/planning-center-models/song-list-text";
import type {
  Musician,
  SongNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import {
  recentHeading,
  songsOnOffer,
  splitSongOffer,
} from "@pcobooster/planning-center-models/song-offer";
import type { SongSuggestionLists } from "@pcobooster/planning-center-models/song-offer";
import type { ReadySong } from "@pcobooster/planning-center-models/songs-ready";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { Check, ChevronLeft, Plus } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useId, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { CommandRetry } from "@/components/command-retry";
import { InlineRetry } from "@/components/inline-retry";
import { NoResultsNotice } from "@/components/no-results-notice";
import { SongHistory } from "@/components/schedule/song-history";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { useDoubleClickGuard } from "@/hooks/use-double-click-guard";
import { useIntentPrefetch } from "@/hooks/use-intent-prefetch";
import type { IntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useIsMobile } from "@/hooks/use-mobile";
import { useNearbyPlays } from "@/hooks/use-nearby-plays";
import type { ServiceChoice } from "@/hooks/use-plan-services";
import { useSettledValue } from "@/hooks/use-settled-value";
import { useSongHistory } from "@/hooks/use-song-history";
import { useNewcomersTo } from "@/hooks/use-song-newcomers";
import {
  createSongOptionsQueryOptions,
  useSongOptions,
} from "@/hooks/use-song-options";
import { useSongSearch } from "@/hooks/use-song-search";
import { useSongSuggestions } from "@/hooks/use-song-suggestions";
import { useSongsReady } from "@/hooks/use-songs-ready";
import { currentDate } from "@/lib/clock";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { cn } from "@/lib/utils";

/** How long a highlighted song must stay highlighted before its preview loads. */
const PREVIEW_SETTLE_MS = 250;
/** History rows the preview shows before "Show all". */
const PREVIEW_HISTORY_ROWS = 8;

const Property = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <>
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="min-w-0 text-sm">{children}</dd>
  </>
);

/** Whether the dialog stays up after a song, remembered for whoever builds sets here. */
const KEEP_OPEN_STORAGE_KEY = "add-song:keep-open";
/** The row that adds what was typed to the library; song ids are numbers. */
const NEW_SONG_ROW = "new-song";
const RETRY_ROW = "try-again";
const NO_SONGS: readonly SongCatalogEntry[] = [];
const NO_SUGGESTIONS: SongSuggestionLists = {
  recentlyPlayed: [],
  comingUp: [],
  resting: [],
};

/** What matters while choosing a song: its keys, tempo, and where it's been sung. */
const SongPreview = ({
  song,
  serviceTypeId,
  planId,
  planDate,
  previousSong,
  onOpenPlan,
}: {
  song: SongCatalogEntry;
  serviceTypeId: string | null;
  planId: string | null;
  planDate: Date;
  previousSong: PreviousSong | null;
  onOpenPlan: () => void;
}) => {
  const history = useSongHistory(song.id);
  const options = useSongOptions(song.id, serviceTypeId);
  const { keys, tempos, keyChange } = songPreviewFacts({
    history: history.data?.entries,
    arrangements: options.data?.arrangements ?? [],
    serviceTypeId,
    previousSong,
    planDate,
    now: currentDate(),
  });
  const optionsPending = isWaiting(options);
  const optionsFailure = loadFailureOf([options]);

  return (
    <div className="flex min-w-0 flex-col gap-4 p-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate text-sm font-medium">{song.title}</p>
        {song.author === "" ? null : (
          <p className="text-muted-foreground truncate text-xs">
            {song.author}
          </p>
        )}
      </div>
      {optionsPending ? (
        <div className="flex flex-col gap-2.5" aria-busy>
          <Skeleton variant="text" className="h-3.5 w-3/5" />
          <Skeleton variant="text" className="h-3.5 w-2/5" />
        </div>
      ) : (
        <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
          {keys.length === 0 ? null : (
            <Property label="Keys">
              <span className="flex flex-wrap gap-1">
                {keys.map((key) => (
                  <Badge key={key} variant="outline">
                    {key}
                  </Badge>
                ))}
              </span>
            </Property>
          )}
          {tempos.length === 0 ? null : (
            <Property label="Tempo">{tempos.join(", ")}</Property>
          )}
          {keyChange === null || previousSong === null ? null : (
            <Property label={`After ${previousSong.endKey}`}>
              {keyChange.key}, {keyChange.change}
            </Property>
          )}
        </dl>
      )}
      {optionsFailure === null ? null : (
        <InlineRetry
          label="Couldn’t load other keys."
          failure={optionsFailure}
        />
      )}
      <SongHistory
        songId={song.id}
        serviceTypeId={serviceTypeId}
        planId={planId}
        planDate={planDate}
        previewRows={PREVIEW_HISTORY_ROWS}
        onOpenPlan={onOpenPlan}
      />
    </div>
  );
};

/** Where else the song is planned or was just sung, or how long since it was. */
const WhenSung = ({
  sungAt,
  planDate,
  nearby,
}: {
  sungAt: Date | null;
  planDate: Date;
  nearby: string | null;
}) => {
  if (nearby !== null) {
    return <span className="text-status-scheduled">{nearby}</span>;
  }
  return sungAt === null ? null : formatCompactAgo(sungAt, planDate);
};

const PaletteSongRow = ({
  song,
  sungAt,
  newcomers,
  inPlan,
  nearby,
  pending,
  planDate,
  intentProps,
  onAdd,
}: {
  song: SongCatalogEntry;
  sungAt: Date | null;
  /** How many of the plan's players would be new to it. */
  newcomers?: SongNewcomers;
  inPlan: boolean;
  /** Another plan close by that has the song, such as "Midweek, Jan 27". */
  nearby: string | null;
  pending: boolean;
  planDate: Date;
  intentProps: IntentPrefetchProps;
  onAdd: (song: SongCatalogEntry) => void;
}) => (
  <CommandItem
    value={song.id}
    disabled={pending}
    {...intentProps}
    onSelect={() => {
      onAdd(song);
    }}
  >
    <span className="min-w-0 flex-1 truncate">{song.title}</span>
    {newcomers === undefined || inPlan ? null : (
      <span className="text-muted-foreground shrink-0 text-xs font-normal tabular-nums">
        New to {newcomers.people.length} of {newcomers.total}
      </span>
    )}
    <span
      data-slot="command-shortcut"
      className="text-muted-foreground max-w-1/2 shrink-0 truncate text-xs font-normal tabular-nums"
    >
      {inPlan ? (
        <Check className="size-3.5" aria-label="In plan" />
      ) : (
        <WhenSung sungAt={sungAt} planDate={planDate} nearby={nearby} />
      )}
    </span>
  </CommandItem>
);

/** The songs to lead with: rested, and still known. */
const ReadySongs = ({
  ready,
  players,
  rowProps,
}: {
  ready: readonly ReadySong[];
  players: readonly Musician[];
  rowProps: (song: SongCatalogEntry) => ComponentProps<typeof PaletteSongRow>;
}) => {
  const newcomers = useNewcomersTo(
    ready.map(({ song }) => song.id),
    players
  );
  return ready.length === 0 ? null : (
    <CommandGroup heading="Ready to sing again">
      {ready.map(({ song, lastSung }) => (
        <PaletteSongRow
          key={song.id}
          {...rowProps(song)}
          sungAt={lastSung}
          newcomers={newcomers.get(song.id)}
        />
      ))}
    </CommandGroup>
  );
};

/**
 * cmdk leaves nothing highlighted when results change under it, so Enter would do
 * nothing; fall back to the first song not in the plan yet.
 */
const activeSongOf = (
  songs: readonly SongCatalogEntry[],
  highlightedSongId: string,
  planSongIds: ReadonlySet<string>,
  canAddNew: boolean
): string => {
  if (
    (canAddNew && highlightedSongId === NEW_SONG_ROW) ||
    songs.some((song) => song.id === highlightedSongId)
  ) {
    return highlightedSongId;
  }
  return (
    songs.find((song) => !planSongIds.has(song.id))?.id ??
    songs[0]?.id ??
    (canAddNew ? NEW_SONG_ROW : "")
  );
};

/**
 * What the list shows: matches for what was typed, or the songs ready to come back and then
 * those sung most recently or planned next.
 */
const usePaletteSongs = (
  query: string,
  {
    open,
    planId,
    serviceTypeId,
    planDate,
    otherSets,
  }: Pick<
    AddSongPaletteProps,
    "open" | "planId" | "serviceTypeId" | "planDate" | "otherSets"
  >
) => {
  // The rested songs shown when someone first pointed at a row; they stay put from then on.
  const [heldReadyIds, setHeldReadyIds] = useState<ReadonlySet<string> | null>(
    null
  );
  const search = useSongSearch(query);
  const suggestions = useSongSuggestions();
  const offered = useSongsReady(suggestions.data, serviceTypeId, planDate);
  const lists = suggestions.data ?? NO_SUGGESTIONS;
  const listed =
    query === ""
      ? songsOnOffer(lists, offered, currentDate())
      : (search.data ?? NO_SONGS);
  const nearbyPlays = useNearbyPlays(open ? listed : NO_SONGS, {
    planId,
    serviceTypeId,
    planDate: planDate ?? currentDate(),
  });
  const { ready, songs, hasComingUp } = splitSongOffer(lists, offered, {
    nearbyPlays,
    heldReadyIds,
    now: currentDate(),
  });
  const rows = {
    nearbyPlays,
    hold: () => {
      setHeldReadyIds(
        (held) => held ?? new Set(ready.map(({ song }) => song.id))
      );
    },
    release: () => {
      setHeldReadyIds(null);
    },
  };
  if (query === "") {
    const failure = loadFailureOf([suggestions]);
    const isPlannedElsewhere = songs.some(
      ({ id }) => otherSets?.has(id) === true
    );
    return {
      ...rows,
      browsing: true,
      ready,
      songs,
      heading:
        failure === null && songs.length > 0
          ? recentHeading(hasComingUp || isPlannedElsewhere)
          : undefined,
      loading: suggestions.data === undefined && !suggestions.isError,
      failure,
    };
  }
  return {
    ...rows,
    browsing: false,
    ready: [],
    heading: undefined,
    songs: listed,
    loading: isWaiting(search),
    failure: loadFailureOf([search]),
  };
};

const NoSongs = ({ query }: { query: string }) => (
  <div className="text-muted-foreground px-4 py-6 text-center text-sm">
    {query === ""
      ? "No songs sung recently. Search your library to add one."
      : `No songs match “${query}”.`}
    <NoResultsNotice />
  </div>
);

/** Adds what was typed to the library and the plan. */
const NewSongRow = ({
  title,
  onChoose,
}: {
  title: string;
  onChoose: () => void;
}) => (
  <CommandItem value={NEW_SONG_ROW} onSelect={onChoose}>
    <Plus aria-hidden />
    <span className="min-w-0 truncate">New song “{title}”</span>
  </CommandItem>
);

/** A song whose arrangements and keys are known before it's added lands with them. */
const useSongOptionsIntent = (serviceTypeId: string | null) => {
  const queryClient = useQueryClient();
  const { getIntentProps } = useIntentPrefetch<string>({
    keyOf: (songId) => songId,
    isFresh: (songId) => {
      if (!isNonEmptyString(serviceTypeId)) {
        return true;
      }
      const options = createSongOptionsQueryOptions(songId, serviceTypeId);
      return isQueryFresh(queryClient, options.queryKey, options.staleTime);
    },
    prefetch: async (songId) => {
      if (!isNonEmptyString(serviceTypeId)) {
        return;
      }
      await queryClient.query(
        speculativeQuery(createSongOptionsQueryOptions(songId, serviceTypeId))
      );
    },
  });
  return getIntentProps;
};

const PaletteFooter = ({
  keepOpen,
  onKeepOpenChange,
}: {
  keepOpen: boolean;
  /** Null when only one song can be chosen. */
  onKeepOpenChange: ((keepOpen: boolean) => void) | null;
}) => {
  const keepOpenId = useId();
  return (
    <div
      className={cn(
        "border-border text-muted-foreground flex items-center gap-4 border-t px-4 py-2.5 text-xs",
        // The rest is keys, which a phone doesn't have.
        onKeepOpenChange === null && "pointer-coarse:hidden"
      )}
    >
      <span className="flex items-center gap-1.5 pointer-coarse:hidden">
        <KbdGroup>
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
        </KbdGroup>
        Navigate
      </span>
      <span className="flex items-center gap-1.5 pointer-coarse:hidden">
        <Kbd>↵</Kbd>
        Choose
      </span>
      <span className="flex items-center gap-1.5 pointer-coarse:hidden">
        <Kbd>Esc</Kbd>
        Close
      </span>
      {onKeepOpenChange === null ? null : (
        <span className="ml-auto flex items-center gap-2 pointer-coarse:min-h-8">
          <label htmlFor={keepOpenId}>Add several</label>
          <Switch
            id={keepOpenId}
            size="sm"
            checked={keepOpen}
            onCheckedChange={onKeepOpenChange}
          />
        </span>
      )}
    </div>
  );
};

/**
 * On a phone, a tapped song's preview takes the list's place, with a way back and a
 * button that adds it.
 */
const TappedSongPreview = ({
  song,
  pending,
  swapping,
  onBack,
  onAdd,
  ...previewProps
}: {
  song: SongCatalogEntry;
  pending: boolean;
  swapping: boolean;
  onBack: () => void;
  onAdd: (song: SongCatalogEntry) => void;
  serviceTypeId: string | null;
  planId: string | null;
  planDate: Date;
  previousSong: PreviousSong | null;
  onOpenPlan: () => void;
}) => (
  <div className="flex h-[min(34rem,60svh)] min-h-0 flex-col">
    <div className="p-1">
      <Button type="button" variant="ghost" size="sm" onClick={onBack}>
        <ChevronLeft />
        Songs
      </Button>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <SongPreview song={song} {...previewProps} />
    </div>
    <div className="p-3">
      <Button
        type="button"
        className="h-11 w-full"
        disabled={pending}
        onClick={() => {
          onAdd(song);
        }}
      >
        {swapping ? "Swap song" : "Add to plan"}
      </Button>
    </div>
  </div>
);

const searchPrompt = (
  swapFor: string | undefined,
  dayLabel: string | undefined
): string => {
  if (swapFor !== undefined) {
    return `Swap “${swapFor}” for`;
  }
  return dayLabel === undefined
    ? "Search songs or paste a list"
    : `Search songs for ${dayLabel}`;
};

const ServiceTabs = ({ choice }: { choice: ServiceChoice | undefined }) =>
  choice === undefined || choice.services.length === 0 ? null : (
    <Tabs
      className="mx-3 mt-2"
      value={choice.timeId}
      onValueChange={(timeId: string) => {
        choice.choose(timeId);
      }}
    >
      <TabsList aria-label="Service">
        {choice.services.map(({ timeId, label }) => (
          <TabsTrigger key={timeId} value={timeId}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );

interface AddSongPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceTypeId: string | null;
  planId: string | null;
  /** The plan's service date, which times and history are counted from. */
  planDate: Date | null;
  /** The song a new one would follow, for how its key sits against it. */
  previousSong: PreviousSong | null;
  planSongIds: ReadonlySet<string>;
  /** Who would play the song. */
  players: readonly Musician[];
  /** Songs other sets being planned already have, with the day of the nearest one. */
  otherSets?: ReadonlyMap<string, string>;
  /** The set's day, such as "Jan 10", where the page behind shows several. */
  dayLabel?: string;
  /** The title of the song the chosen one takes the place of, when it isn't one more. */
  swapFor?: string;
  /** Which service to add to, where the plan holds several. */
  service?: ServiceChoice;
  pendingSongId: string | null;
  onChooseSong: (song: SongCatalogEntry) => void;
  /** Adds a song Planning Center doesn't have yet; null for people who can't. */
  onNewSong: ((title: string) => void) | null;
  /** Hears a list of songs pasted into the search. */
  onPasteList: (songs: readonly WrittenSong[]) => void;
}

/**
 * Choosing a song: search, or browse what was sung most recently, with the highlighted
 * song's keys, tempo, and history beside the list. Enter chooses it and closes, unless the dialog is kept open for more.
 */
export const AddSongPalette = ({
  open,
  onOpenChange,
  serviceTypeId,
  planId,
  planDate,
  previousSong,
  planSongIds,
  players,
  otherSets,
  dayLabel,
  swapFor,
  service,
  pendingSongId,
  onChooseSong,
  onNewSong,
  onPasteList,
}: AddSongPaletteProps) => {
  const [keepOpenValue, setKeepOpenValue] = useBrowserStorage(
    KEEP_OPEN_STORAGE_KEY
  );
  const swapping = swapFor !== undefined;
  const dialogTitle = swapping ? "Swap song" : "Add song";
  const keepOpen = !swapping && keepOpenValue === "true";
  const inputRef = useRef<HTMLInputElement>(null);
  const isNewPress = useDoubleClickGuard();
  // Chosen since the dialog opened, so the highlight moves on before the plan shows them.
  const [chosenSongIds, setChosenSongIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [query, setQuery] = useState("");
  const [highlightedSongId, setHighlightedSongId] = useState("");
  const [tappedSong, setTappedSong] = useState<SongCatalogEntry | null>(null);
  // Phones preview on tap; wider screens show the preview beside the list.
  const sidePreview = !useIsMobile();
  const deferredQuery = useDeferredValue(query).trim();
  const serviceDate = planDate ?? currentDate();
  const {
    browsing,
    heading,
    ready,
    songs,
    loading,
    failure,
    nearbyPlays,
    hold,
    release,
  } = usePaletteSongs(deferredQuery, {
    open,
    planId,
    serviceTypeId,
    planDate,
    otherSets,
  });
  const listedSongs = [...ready.map(({ song }) => song), ...songs];
  // After a failed search the song may well be there, so adding it could make a second one.
  const canAddNew = onNewSong !== null && !browsing && failure === null;
  const activeSongId =
    failure === null
      ? activeSongOf(
          listedSongs,
          highlightedSongId,
          new Set([...planSongIds, ...chosenSongIds]),
          canAddNew
        )
      : RETRY_ROW;
  const previewSongId = useSettledValue(activeSongId, PREVIEW_SETTLE_MS);
  const previewSong =
    listedSongs.find((song) => song.id === previewSongId) ?? null;
  const getIntentProps = useSongOptionsIntent(serviceTypeId);

  const startFresh = () => {
    setQuery("");
    setHighlightedSongId("");
    setTappedSong(null);
    setChosenSongIds(new Set());
    release();
  };
  /** Closing starts the next search fresh. */
  const setOpen = (nextOpen: boolean) => {
    if (!nextOpen) {
      startFresh();
    }
    onOpenChange(nextOpen);
  };
  const chooseSong = (song: SongCatalogEntry) => {
    // Kept open, a double click or a held Enter must not add a second song.
    if (!isNewPress()) {
      return;
    }
    onChooseSong(song);
    if (!keepOpen) {
      setOpen(false);
      return;
    }
    setChosenSongIds((current) => new Set(current).add(song.id));
    setHighlightedSongId("");
    setTappedSong(null);
    // The next search types over this one.
    inputRef.current?.select();
  };
  const close = () => {
    setOpen(false);
  };
  const rowProps = (song: SongCatalogEntry) => ({
    song,
    sungAt: song.lastScheduledAt,
    inPlan: planSongIds.has(song.id),
    nearby: otherSets?.get(song.id) ?? nearbyPlays.get(song.id)?.label ?? null,
    pending: pendingSongId === song.id,
    planDate: serviceDate,
    intentProps: getIntentProps(song.id),
    onAdd: sidePreview ? chooseSong : setTappedSong,
  });

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={dialogTitle}
      description="Search the song catalog"
      className="sm:max-w-2xl"
    >
      {tappedSong === null ? null : (
        <TappedSongPreview
          key={tappedSong.id}
          song={tappedSong}
          pending={pendingSongId === tappedSong.id}
          swapping={swapping}
          onBack={() => {
            setTappedSong(null);
          }}
          onAdd={chooseSong}
          serviceTypeId={serviceTypeId}
          planId={planId}
          planDate={serviceDate}
          previousSong={previousSong}
          onOpenPlan={close}
        />
      )}
      <Command
        className={cn(tappedSong !== null && "hidden")}
        shouldFilter={false}
        value={activeSongId}
        onValueChange={(songId) => {
          hold();
          setHighlightedSongId(songId);
        }}
        label={dialogTitle}
      >
        <CommandInput
          ref={inputRef}
          value={query}
          onValueChange={setQuery}
          onPaste={(event) => {
            const pasted = swapping
              ? null
              : parseSongList(event.clipboardData.getData("text/plain"));
            if (pasted !== null) {
              event.preventDefault();
              startFresh();
              onPasteList(pasted);
            }
          }}
          placeholder={searchPrompt(swapFor, dayLabel)}
          autoFocus
        />
        <ServiceTabs choice={service} />
        <div
          className={cn(
            "mt-1 grid h-[min(26rem,60svh)] grid-cols-1",
            previewSong !== null && "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
          )}
        >
          <CommandList className="max-h-none">
            {loading ? (
              <div className="flex flex-col gap-3 p-4" aria-busy>
                <Skeleton variant="text" className="h-3.5 w-3/4" />
                <Skeleton variant="text" className="h-3.5 w-1/2" />
                <Skeleton variant="text" className="h-3.5 w-2/3" />
              </div>
            ) : (
              <>
                {listedSongs.length === 0 && failure === null ? (
                  <NoSongs query={deferredQuery} />
                ) : null}
                {failure === null ? (
                  <ReadySongs
                    ready={ready}
                    players={players}
                    rowProps={rowProps}
                  />
                ) : null}
                <CommandGroup heading={heading}>
                  {failure === null ? null : (
                    <CommandRetry
                      value={RETRY_ROW}
                      label={
                        browsing
                          ? "Couldn’t load recent songs"
                          : "Couldn’t search songs"
                      }
                      failure={failure}
                    />
                  )}
                  {songs.map((song) => (
                    <PaletteSongRow key={song.id} {...rowProps(song)} />
                  ))}
                  {canAddNew ? (
                    <NewSongRow
                      title={deferredQuery}
                      onChoose={() => {
                        startFresh();
                        onNewSong(deferredQuery);
                      }}
                    />
                  ) : null}
                </CommandGroup>
              </>
            )}
          </CommandList>
          {previewSong === null ? null : (
            <div className="animate-in fade-in-0 slide-in-from-right-2 border-hairline hidden min-w-0 overflow-y-auto overscroll-contain border-l duration-150 ease-out motion-reduce:animate-none md:block">
              <SongPreview
                key={previewSong.id}
                song={previewSong}
                serviceTypeId={serviceTypeId}
                planId={planId}
                planDate={serviceDate}
                previousSong={previousSong}
                onOpenPlan={close}
              />
            </div>
          )}
        </div>
        <PaletteFooter
          keepOpen={keepOpen}
          onKeepOpenChange={
            swapping
              ? null
              : (next) => {
                  setKeepOpenValue(next ? "true" : null);
                }
          }
        />
      </Command>
    </CommandDialog>
  );
};

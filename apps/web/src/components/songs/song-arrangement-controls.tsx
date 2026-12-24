import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import {
  arrangementDisplayName,
  arrangementPickerDetail,
  keyEndingLabel,
  keyLabel,
  songPageSelection,
} from "@pcobooster/planning-center-models/song-detail";
import type {
  SongPageSearch,
  SongPageSelection,
} from "@pcobooster/planning-center-models/song-detail";
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HoverLabel } from "@/components/ui/hover-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** The song's page and its chart, which share `?arrangement=&key=`. */
export type SongRoute = "/songs/$songId" | "/songs/$songId/chart";

export interface SongSelection {
  /** Null until the song's arrangements load. */
  readonly selection: SongPageSelection<ChordChartArrangement> | null;
  /** Shows another arrangement or key, replacing the URL. */
  readonly show: (search: SongPageSearch) => void;
}

/**
 * The arrangement and key the URL names, else the first active arrangement and its first key.
 * A stale or missing choice is written back into the URL (replacing it), so a link copied from
 * the page always opens what was on screen. `current` is false while the arrangements are a saved
 * copy, which may lack the one the URL names, so the URL waits for the current ones.
 */
export const useSongSelection = (
  songId: string,
  route: SongRoute,
  arrangements: readonly ChordChartArrangement[] | undefined,
  requested: SongPageSearch,
  { current }: { readonly current: boolean }
): SongSelection => {
  const navigate = useNavigate();
  const selection =
    arrangements === undefined
      ? null
      : songPageSelection(arrangements, requested);
  const show = (search: SongPageSearch) => {
    void navigate({
      to: route,
      params: { songId },
      search: { arrangement: search.arrangement, key: search.key },
      replace: true,
      resetScroll: false,
    });
  };
  const stale = current && selection?.stale === true;
  const arrangementId = selection?.search.arrangement;
  const keyId = selection?.search.key;
  useEffect(() => {
    if (stale) {
      void navigate({
        to: route,
        params: { songId },
        search: { arrangement: arrangementId, key: keyId },
        replace: true,
        resetScroll: false,
      });
    }
  }, [stale, arrangementId, keyId, navigate, route, songId]);
  return { selection, show };
};

const ArrangementMenuItem = ({
  arrangement,
  selected,
  onSelect,
}: {
  arrangement: ChordChartArrangement;
  selected: boolean;
  onSelect: (arrangement: ChordChartArrangement) => void;
}) => {
  const detail = arrangementPickerDetail(arrangement);
  return (
    <DropdownMenuItem
      onClick={() => {
        onSelect(arrangement);
      }}
    >
      {/* The name comes first and keeps its room; tempo and keys sit under it. */}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">
          {arrangementDisplayName(arrangement.name)}
        </span>
        {detail === "" ? null : (
          <span className="text-muted-foreground truncate text-xs font-normal tabular-nums">
            {detail}
          </span>
        )}
      </span>
      <Check className={selected ? undefined : "invisible"} aria-hidden />
      {selected ? <span className="sr-only">(shown)</span> : null}
    </DropdownMenuItem>
  );
};

/**
 * The arrangement shown, as the app's filled select: a menu of every arrangement (tempo and
 * keys under each name, archived ones last), and New arrangement for people who can add one.
 * A song with one arrangement and nothing to add shows its name plainly. Choosing one shows
 * its first key.
 */
export const ArrangementPicker = ({
  arrangements,
  arrangement,
  onShow,
  onCreate,
}: {
  /** Active first, then archived. */
  arrangements: readonly ChordChartArrangement[];
  arrangement: ChordChartArrangement;
  onShow: (search: SongPageSearch) => void;
  /** Starts a new arrangement; absent for people who can't create one. */
  onCreate?: () => void;
}) => {
  const name = arrangementDisplayName(arrangement.name);
  if (arrangements.length < 2 && onCreate === undefined) {
    return (
      <p className="min-w-0 truncate text-sm font-medium">
        {name}
        {arrangement.archived ? (
          <span className="text-muted-foreground font-normal"> · Archived</span>
        ) : null}
      </p>
    );
  }
  const active = arrangements.filter((candidate) => !candidate.archived);
  const archived = arrangements.filter((candidate) => candidate.archived);
  const select = (chosen: ChordChartArrangement) => {
    if (chosen.id !== arrangement.id) {
      onShow({ arrangement: chosen.id, key: chosen.keys[0]?.id });
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="input"
            size="sm"
            className="max-w-full min-w-0"
            aria-label={`Arrangement: ${name}`}
          />
        }
      >
        <span className="truncate font-medium">{name}</span>
        {arrangement.archived ? (
          <span className="text-muted-foreground">Archived</span>
        ) : null}
        <ChevronsUpDown className="text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-80 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuGroup>
          {active.map((candidate) => (
            <ArrangementMenuItem
              key={candidate.id}
              arrangement={candidate}
              selected={candidate.id === arrangement.id}
              onSelect={select}
            />
          ))}
        </DropdownMenuGroup>
        {archived.length === 0 ? null : (
          <>
            {active.length === 0 ? null : <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              <DropdownMenuLabel>Archived</DropdownMenuLabel>
              {archived.map((candidate) => (
                <ArrangementMenuItem
                  key={candidate.id}
                  arrangement={candidate}
                  selected={candidate.id === arrangement.id}
                  onSelect={select}
                />
              ))}
            </DropdownMenuGroup>
          </>
        )}
        {onCreate === undefined ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onCreate}>
              <Plus aria-hidden />
              New arrangement…
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/**
 * The arrangement's keys as the app's segmented tabs, only when it has two or more: the key
 * picks which chart opens and which key's files show. A key that ends elsewhere says so on
 * hover.
 */
export const KeyTabs = ({
  arrangement,
  keyId,
  onShow,
}: {
  arrangement: ChordChartArrangement;
  keyId: string | null;
  onShow: (search: SongPageSearch) => void;
}) => {
  if (arrangement.keys.length < 2 || keyId === null) {
    return null;
  }
  return (
    <Tabs
      value={keyId}
      onValueChange={(value) => {
        const chosen = arrangement.keys.find((key) => key.id === value);
        if (chosen !== undefined && chosen.id !== keyId) {
          onShow({ arrangement: arrangement.id, key: chosen.id });
        }
      }}
      className="min-w-0"
    >
      <TabsList
        aria-label="Key"
        className="max-w-full justify-start overflow-x-auto overscroll-x-contain"
      >
        {arrangement.keys.map((key) => {
          const ending = keyEndingLabel(key);
          if (ending === null) {
            return (
              <TabsTrigger key={key.id} value={key.id} className="flex-none">
                {keyLabel(key)}
              </TabsTrigger>
            );
          }
          return (
            <HoverLabel
              key={key.id}
              label={ending}
              side="bottom"
              trigger={<TabsTrigger value={key.id} className="flex-none" />}
            >
              {keyLabel(key)}
            </HoverLabel>
          );
        })}
      </TabsList>
    </Tabs>
  );
};

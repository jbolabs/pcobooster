import { createOptimisticSongPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import type { PlanInsertion } from "@pcobooster/planning-center-models/plan-item-order";
import {
  previousSongBefore,
  songBeforeItem,
  songPreviewFacts,
} from "@pcobooster/planning-center-models/song-library";
import type { PreviousSong } from "@pcobooster/planning-center-models/song-library";
import { recentHeading } from "@pcobooster/planning-center-models/song-offer";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { EmptyState } from "../../../components/empty-state";
import { KeyBadge } from "../../../components/key-badge";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { Spacing } from "../../../design/metrics";
import { useClock } from "../../../lib/environment";
import type { PlanContentWriter } from "../content-writes";
import { EditorNote, EditorSection, EditorSheet } from "../editor-sheet";
import { ReadStatus } from "../read-status";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { songReads } from "./reads";
import { goesAfterRow, previewFactRows } from "./song-facts";
import type { PreviewFactRow } from "./song-facts";
import { SongHistory, usePlanDate } from "./song-history";
import { SongRows } from "./song-rows";
import type { SongRowContext } from "./song-rows";
import { usePaletteSongs } from "./use-palette-songs";

/** History rows the song preview shows before "Show all". */
const PREVIEW_HISTORY_ROWS = 8;

interface PaletteContext {
  ids: PlanIds;
  planDate: Date;
  /** The song a chosen one would follow, for how its key sits against it. */
  previousSong: PreviousSong | null;
  planSongIds: ReadonlySet<string>;
  /** The row it will follow, unless it takes another song's place. */
  goesAfter: PreviewFactRow | null;
  actionTitle: string;
}

const FactRow = ({ label, value }: PreviewFactRow) => (
  <View
    style={{
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 12,
    }}
  >
    <AppText font="rowDetail" color={colors.inkSecondary}>
      {label}
    </AppText>
    <AppText font="rowDetail" style={{ flexShrink: 1, textAlign: "right" }}>
      {value}
    </AppText>
  </View>
);

/** What matters while choosing a song: the keys it was sung in, its tempos, how its key meets
 * the song before, and where it was sung. Facts only; the action sits at the bottom. */
const SongPreview = ({
  song,
  palette,
  busy,
  onChoose,
  onClose,
}: {
  song: SongCatalogEntry;
  palette: PaletteContext;
  busy: boolean;
  onChoose: () => void;
  onClose: () => void;
}) => {
  const context = useProductClient();
  const now = useClock().now();
  const { ids } = palette;
  const options = useQuery(
    songReads.options(context, ids.serviceTypeId, song.id)
  );
  const history = useQuery(songReads.schedule(context, song.id));
  const facts = previewFactRows(
    songPreviewFacts({
      history: history.data?.entries,
      arrangements: options.data?.arrangements ?? [],
      serviceTypeId: ids.serviceTypeId,
      previousSong: palette.previousSong,
      planDate: palette.planDate,
      now,
    }),
    palette.previousSong
  );
  return (
    <EditorSheet
      title={song.title}
      onClose={onClose}
      actions={[
        {
          title: palette.actionTitle,
          role: "prominent",
          onPress: onChoose,
          disabled: busy,
          testID: "song-palette-add",
        },
      ]}
    >
      {song.author === "" ? null : <EditorNote>{song.author}</EditorNote>}
      {palette.planSongIds.has(song.id) ? (
        <EditorNote font="meta">✓ Already in this plan</EditorNote>
      ) : null}
      <EditorSection title="Facts">
        {palette.goesAfter === null ? null : <FactRow {...palette.goesAfter} />}
        {options.data === undefined && options.error === null ? (
          <ReadStatus error={null} />
        ) : (
          <>
            {facts.empty ? (
              <AppText font="rowDetail" color={colors.inkSecondary}>
                No keys or tempo in Planning Center yet.
              </AppText>
            ) : null}
            {facts.keys.length === 0 ? null : (
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <AppText font="rowDetail" color={colors.inkSecondary}>
                  Keys
                </AppText>
                <View
                  testID="song-preview-keys"
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    justifyContent: "flex-end",
                    gap: 4,
                  }}
                >
                  {facts.keys.map((key) => (
                    <KeyBadge key={key} songKey={key} />
                  ))}
                </View>
              </View>
            )}
            {facts.rows.map((row) => (
              <FactRow key={row.label} {...row} />
            ))}
          </>
        )}
      </EditorSection>
      <SongHistory
        songId={song.id}
        ids={ids}
        planDate={palette.planDate}
        previewRows={PREVIEW_HISTORY_ROWS}
      />
    </EditorSheet>
  );
};

/** The library's own date, for songs listed by it. */
const byLibraryDate = (songs: readonly SongCatalogEntry[]) =>
  songs.map((song) => ({ song, sungAt: song.lastScheduledAt }));

export const SongPalette = ({
  ids,
  writer,
  insertion,
  replacing,
  onClose,
  onReplaced,
}: {
  ids: PlanIds;
  writer: PlanContentWriter;
  insertion?: PlanInsertion;
  replacing?: string;
  onClose: () => void;
  onReplaced: (id: string) => void;
}) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const planDate = usePlanDate(ids);
  const items = useQuery(planReads.items(context, ids));
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<SongCatalogEntry | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query.trim().toLowerCase());
    }, 200);
    return () => {
      clearTimeout(timer);
    };
  }, [query]);
  const planItems = items.data ?? [];
  const planSongIds = new Set(
    planItems.flatMap((item) => (item.song === null ? [] : [item.song.id]))
  );
  const { search, suggestions, offer, nearbyPlays, hold } = usePaletteSongs(
    debounced,
    ids,
    planDate,
    planSongIds
  );
  const palette: PaletteContext = {
    ids,
    planDate,
    previousSong:
      replacing === undefined
        ? previousSongBefore(planItems, insertion?.afterItemId ?? null)
        : songBeforeItem(planItems, replacing),
    planSongIds,
    goesAfter:
      replacing === undefined
        ? goesAfterRow(planItems, insertion?.afterItemId ?? null)
        : null,
    actionTitle: replacing === undefined ? "Add to plan" : "Replace",
  };
  /** Adds the song with the arrangement, key, layout and length its loaded options suggest;
   * without them Planning Center's defaults apply on the server. */
  const choose = (song: SongCatalogEntry) => {
    setBusy(true);
    void (async () => {
      const options = cache.getQueryData(
        songReads.options(context, ids.serviceTypeId, song.id).queryKey
      );
      const suggested = options?.arrangements.find(
        (value) => value.id === options.suggestedArrangementId
      );
      const created = await writer.createItem(
        {
          songId: song.id,
          title: options?.song.title ?? song.title,
          arrangementId: options?.suggestedArrangementId ?? undefined,
          keyId: options?.suggestedKeyId ?? undefined,
          selectedLayoutId: options?.suggestedLayoutId ?? undefined,
          length:
            suggested?.length === null || suggested?.length === undefined
              ? undefined
              : Math.round(suggested.length),
        },
        createOptimisticSongPlanItem(`optimistic-song-${song.id}`, song, 0),
        insertion
      );
      if (created === null) {
        setBusy(false);
        return;
      }
      if (replacing !== undefined) {
        onReplaced(replacing);
      }
      onClose();
    })();
  };
  if (selected !== null) {
    return (
      <SongPreview
        song={selected}
        palette={palette}
        busy={busy}
        onChoose={() => {
          choose(selected);
        }}
        onClose={onClose}
      />
    );
  }
  const row: SongRowContext = {
    planDate,
    planSongIds,
    nearbyPlays,
  };
  const browsed =
    suggestions.data === undefined ? (
      <ReadStatus
        error={suggestions.error}
        retry={() => {
          void suggestions.refetch();
        }}
      />
    ) : (
      <>
        {offer.ready.length === 0 && offer.songs.length === 0 ? (
          <EmptyState
            artwork="songs"
            title="No songs sung yet"
            description="Search the library to add a song."
          />
        ) : null}
        <SongRows
          title="Ready to sing again"
          songs={offer.ready.map(({ song, lastSung }) => ({
            song,
            sungAt: lastSung,
          }))}
          row={row}
          onSelect={setSelected}
        />
        <SongRows
          title={recentHeading(offer.hasComingUp)}
          songs={byLibraryDate(offer.songs)}
          row={row}
          onSelect={setSelected}
        />
      </>
    );
  const found =
    search.data === undefined ? (
      <ReadStatus
        error={search.error}
        retry={() => {
          void search.refetch();
        }}
      />
    ) : (
      <>
        {search.data.length === 0 && !search.isFetching ? (
          <EmptyState
            artwork="search"
            title={`No results for “${query.trim()}”`}
            description="Check the spelling or try a new search."
          />
        ) : null}
        <SongRows
          title="Search results"
          songs={byLibraryDate(search.data)}
          row={row}
          onSelect={setSelected}
        />
      </>
    );
  return (
    <EditorSheet
      title={replacing === undefined ? "Add song" : "Replace song"}
      onClose={onClose}
    >
      <TextInput
        accessibilityLabel="Search songs"
        testID="song-search-field"
        placeholder="Search songs"
        style={{
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: 12,
          color: colors.ink,
          backgroundColor: colors.surfaceSecondary,
          fontSize: 17,
        }}
        value={query}
        onChangeText={setQuery}
      />
      {/* A row must not move away from a finger once it is down. */}
      <View onTouchStart={hold} style={{ gap: Spacing.xl }}>
        {debounced === "" ? browsed : found}
      </View>
    </EditorSheet>
  );
};

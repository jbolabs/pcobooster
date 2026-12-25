import type { NativeStackHeaderItem } from "expo-router";
import { Stack, useRouter } from "expo-router";
import { Fragment } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  View,
} from "react-native";

import { accountHeaderItem } from "../../app-shell/account-button";
import { usePullToRefresh } from "../../app-shell/connection";
import { listPaneStyle } from "../../app-shell/list-pane-style";
import { failureMessage } from "../../app-shell/queries";
import { NothingSelected, TwoPane } from "../../app-shell/two-pane";
import { EmptyState } from "../../components/empty-state";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { InfoBanner } from "../../components/info-banner";
import { LoadingOrOffline, OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { SkeletonRow } from "../../components/skeleton";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { songLoadFailure, songLoadFailureCopy } from "./detail";
import {
  songLibraryFilterLabel,
  songLibraryFilters,
  songLibrarySorts,
} from "./library";
import type { SongRowData } from "./library";
import { RECENT_SETS_HREF, ROTATION_HREF } from "./reads";
import { SongDetailPane } from "./song-detail-screen";
import { SongRow } from "./song-row";
import { useSongLibrary } from "./use-song-library";
import type { SongLibraryModel } from "./use-song-library";

const styles = StyleSheet.create({
  banner: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  content: { paddingBottom: Spacing.xxxl },
  empty: { flexGrow: 1, justifyContent: "center", paddingTop: Spacing.huge },
  footer: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  header: {
    backgroundColor: colors.surfaceCanvas,
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.xxxl,
    paddingTop: Spacing.lg,
  },
  setsCard: {
    marginBottom: Spacing.md,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
  },
  setsRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  skeleton: { marginHorizontal: Spacing.lg },
  summary: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xxxl,
    paddingVertical: Spacing.sm,
  },
});

/** Scroll offsets up to here show the list's first rows, below the collapsed header. */
const LIST_START_OFFSET = -100;

const SKELETON_WIDTHS = [
  [180, 110],
  [140, 90],
  [200, 120],
  [120, 80],
  [170, 130],
  [150, 70],
  [190, 100],
  [130, 110],
] as const;

/** Placeholder rows while the library loads for the first time. */
const LibrarySkeleton = () => (
  <View accessibilityLabel="Loading songs" accessible testID="songs-skeleton">
    <SurfaceCard padding="none" style={styles.skeleton}>
      {SKELETON_WIDTHS.map(([title, detail]) => (
        <View
          key={`${title}-${detail}`}
          style={{ paddingHorizontal: Spacing.lg }}
        >
          <SkeletonRow
            detailWidth={detail}
            showsAvatar={false}
            titleWidth={title}
          />
        </View>
      ))}
    </SurfaceCard>
  </View>
);

/** The filter and sort menu (Swift `filterMenu`): sorting is by relevance while searching. */
const filterItem = (model: SongLibraryModel): NativeStackHeaderItem => ({
  type: "menu",
  label: "Filter and sort",
  accessibilityLabel: `Filter and sort songs, ${songLibraryFilterLabel(model.filter)}`,
  icon: {
    type: "sfSymbol",
    name: model.isTidying
      ? "line.3.horizontal.decrease.circle.fill"
      : "line.3.horizontal.decrease",
  },
  menu: {
    // Each group keeps its own checkmark; a single-choice menu allows one in all of them.
    multiselectable: true,
    items: [
      {
        type: "submenu",
        label: "Show",
        inline: true,
        items: songLibraryFilters.map((option) => ({
          type: "action" as const,
          label: option.label,
          state:
            model.filter === option.value ? ("on" as const) : ("off" as const),
          onPress: () => {
            model.chooseFilter(option.value);
          },
        })),
      },
      {
        type: "submenu",
        label: model.isSearching
          ? "Sorted by relevance while searching"
          : "Sort by",
        inline: true,
        items: songLibrarySorts.map((option) => ({
          type: "action" as const,
          label: option.label,
          disabled: model.isSearching,
          state:
            model.sort === option.value ? ("on" as const) : ("off" as const),
          onPress: () => {
            model.chooseSort(option.value);
          },
        })),
      },
    ],
  },
});

/** What stands in for the list when there is nothing to list, or null to list it. */
const libraryPlaceholder = (model: SongLibraryModel) => {
  const { features, library, listing } = model;
  if (features.isPending) {
    return (
      <LoadingOrOffline>
        <LibrarySkeleton />
      </LoadingOrOffline>
    );
  }
  if (!features.chordCharts) {
    return (
      <EmptyState
        artwork="songs"
        description="The song library isn’t turned on for this account."
        title="Songs unavailable"
      />
    );
  }
  if (listing === null) {
    if (library.error === null) {
      return (
        <LoadingOrOffline>
          <LibrarySkeleton />
        </LoadingOrOffline>
      );
    }
    const failure = songLoadFailure(library.error);
    const copy = songLoadFailureCopy(failure);
    return (
      <EmptyState
        actions={
          <PillButton
            kind="secondary"
            onPress={() => {
              void library.refetch();
            }}
            testID="songs-retry"
            title="Try again"
          />
        }
        artwork="alert"
        description={
          failure.kind === "no-access"
            ? copy.message
            : failureMessage(library.error)
        }
        title="Songs didn’t load"
      />
    );
  }
  if (listing.sections.length > 0 || listing.recent.length > 0) {
    return null;
  }
  if (model.isSearching) {
    return (
      <EmptyState
        actions={
          model.isTidying ? (
            <PillButton
              kind="secondary"
              onPress={() => {
                model.chooseFilter("all");
              }}
              title="Show all songs"
            />
          ) : undefined
        }
        artwork="search"
        description={
          model.isTidying
            ? "Try All songs, or add it in Planning Center."
            : "Add it in Planning Center to start its chart."
        }
        title={`No songs match “${model.query}”`}
      />
    );
  }
  if (model.isTidying) {
    return (
      <EmptyState
        artwork="rocket-mark"
        description="Every song has been on a plan in this time."
        title="Nothing to tidy up"
      />
    );
  }
  return (
    <EmptyState
      artwork="songs"
      description="Songs in Planning Center Services appear here."
      title="No songs yet"
    />
  );
};

interface Section {
  readonly key: string;
  readonly title: string | null;
  readonly count?: number;
  readonly data: readonly SongRowData[];
}

const sectionsOf = (model: SongLibraryModel): Section[] => {
  const { listing } = model;
  if (listing === null) {
    return [];
  }
  const sections: Section[] = [];
  if (listing.recent.length > 0) {
    sections.push({
      key: "recent",
      title: "Recently opened",
      data: listing.recent,
    });
  }
  for (const section of listing.sections) {
    let title: string | null = null;
    if (section.letter !== null) {
      title = section.letter;
    } else if (model.isSearching) {
      title = "Matching songs";
    } else if (listing.recent.length > 0) {
      title = "All songs";
    }
    sections.push({
      key: section.id,
      title,
      count: model.isSearching ? section.rows.length : undefined,
      data: section.rows,
    });
  }
  return sections;
};

/** The one-line summary, and in a tidy-up filter why hiding in Planning Center is safe. */
const Summary = ({ model }: { model: SongLibraryModel }) =>
  model.summary === null ? null : (
    <View style={styles.summary}>
      <AppText
        accessibilityLiveRegion="polite"
        color={colors.inkSecondary}
        font="rowDetail"
        testID="songs-summary"
      >
        {model.summary}
      </AppText>
      {model.isTidying ? (
        <AppText color={colors.inkSecondary} font="meta">
          Hiding a song in Planning Center keeps its history and takes it out of
          search.
        </AppText>
      ) : null}
    </View>
  );

const PLAYED_LINKS = [
  { href: RECENT_SETS_HREF, testID: "songs-recent-sets", title: "Recent sets" },
  { href: ROTATION_HREF, testID: "songs-rotation", title: "Rotation" },
] as const;

/** The ways to what was played lately, above the songs themselves. */
const PlayedLinks = () => {
  const router = useRouter();
  return (
    <SurfaceCard padding="none" style={styles.setsCard}>
      {PLAYED_LINKS.map(({ href, testID, title }, index) => (
        <Fragment key={href}>
          {index > 0 ? <Hairline color={colors.hairlineSubtle} /> : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              router.push(href);
            }}
            style={({ pressed }) => [
              styles.setsRow,
              pressed ? { backgroundColor: colors.surfaceHighlight } : null,
            ]}
            testID={testID}
          >
            <AppText font="rowTitle">{title}</AppText>
            <Glyph color={colors.inkTertiary} size={13} symbol="chevronRight" />
          </Pressable>
        </Fragment>
      ))}
    </SurfaceCard>
  );
};

/** A failed refresh keeps the saved list on screen and says so. */
const RefreshFailure = ({ model }: { model: SongLibraryModel }) => {
  const { library } = model;
  if (library.data === undefined || library.error === null) {
    return null;
  }
  return (
    <View style={styles.banner}>
      <InfoBanner
        action={
          <PillButton
            kind="outline"
            onPress={() => {
              void library.refetch();
            }}
            size="small"
            title="Retry"
          />
        }
        message={`Songs didn’t refresh, so this is the last list loaded. ${failureMessage(library.error)}`}
        tone="destructive"
      />
    </View>
  );
};

const TruncatedNote = ({ model }: { model: SongLibraryModel }) => {
  const { data } = model.library;
  if (data === undefined || !data.truncated) {
    return null;
  }
  return (
    <View style={styles.footer}>
      <AppText color={colors.inkSecondary} font="meta" testID="songs-truncated">
        {`Planning Center sent the first ${data.songs.length.toLocaleString("en-US")} visible songs, A to Z, so later titles aren’t listed.`}
      </AppText>
    </View>
  );
};

/**
 * The Songs tab root (Swift `SongsHomeView`, the web's `/songs`): the organization's song
 * library, shown only with the `chordCharts` flag. Search ranks by relevance across titles,
 * writers, and themes; the filter finds songs no plan has used in a while; the sort orders by
 * recent use, title (by letter), or longest unused. Pull to refresh.
 */
export const SongsHome = () => {
  const model = useSongLibrary();
  const pull = usePullToRefresh(model.refresh);
  const placeholder = libraryPlaceholder(model);
  const refreshControl = <RefreshControl {...pull} />;
  const showsControls = model.features.chordCharts;
  const list =
    placeholder === null ? (
      <SectionList
        ListFooterComponent={<TruncatedNote model={model} />}
        ListHeaderComponent={
          <>
            <OfflineNotice savedAt={model.library.dataUpdatedAt} />
            <RefreshFailure model={model} />
            <Summary model={model} />
            {model.isSearching || model.isTidying ? null : <PlayedLinks />}
          </>
        }
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        initialNumToRender={20}
        keyExtractor={(row, index) => `${row.id}-${index}`}
        keyboardDismissMode="on-drag"
        onScroll={({ nativeEvent }) => {
          model.setShowsListStart(
            nativeEvent.contentOffset.y <= LIST_START_OFFSET
          );
        }}
        refreshControl={refreshControl}
        extraData={model.selectedId}
        renderItem={({ item, index, section }) => (
          <SongRow
            isFirst={index === 0}
            isLast={index === section.data.length - 1}
            now={model.now}
            onActions={() => {
              model.showActions(item);
            }}
            onOpen={() => {
              model.open(item.id);
            }}
            row={item}
            selected={item.id === model.selectedId}
          />
        )}
        renderSectionHeader={({ section }) =>
          section.title === null ? null : (
            <View style={styles.header}>
              <SectionHeader count={section.count} title={section.title} />
            </View>
          )
        }
        sections={sectionsOf(model)}
        stickySectionHeadersEnabled={
          model.sort === "title" && !model.isSearching
        }
        style={listPaneStyle(model.beside)}
        testID="songs-library"
      />
    ) : (
      <ScrollView
        contentContainerStyle={styles.empty}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={model.features.chordCharts ? refreshControl : undefined}
        style={listPaneStyle(model.beside)}
        testID="songs-library-placeholder"
      >
        {placeholder}
      </ScrollView>
    );
  return (
    <>
      <Stack.Screen
        options={{
          // A title that collapsed with the list would move the detail beside it.
          headerLargeTitleEnabled: !model.beside,
          headerSearchBarOptions: showsControls
            ? {
                placeholder: "Search songs, writers, or themes",
                hideWhenScrolling: false,
                onChangeText: (event) => {
                  model.setSearchText(event.nativeEvent.text);
                },
                onCancelButtonPress: () => {
                  model.setSearchText("");
                },
              }
            : undefined,
          unstable_headerRightItems: () =>
            showsControls
              ? [accountHeaderItem(), filterItem(model)]
              : [accountHeaderItem()],
        }}
      />
      <TwoPane
        detail={
          model.selectedId === null ? (
            <NothingSelected artwork="songs" title="No song selected" />
          ) : (
            <SongDetailPane key={model.selectedId} songId={model.selectedId} />
          )
        }
        list={list}
      />
    </>
  );
};

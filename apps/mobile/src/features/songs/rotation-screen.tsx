import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import { nearestDates } from "@pcobooster/planning-center-models/song-rotation";
import type {
  RotationRow,
  SongRotation,
} from "@pcobooster/planning-center-models/song-rotation";
import { Stack, useRouter } from "expo-router";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { accountHeaderItem } from "../../app-shell/account-button";
import { usePullToRefresh } from "../../app-shell/connection";
import { failureMessage } from "../../app-shell/queries";
import { EmptyState } from "../../components/empty-state";
import { LoadingOrOffline, OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Radius, Spacing } from "../../design/metrics";
import { ReadStatus } from "../plan/read-status";
import { songHref } from "./reads";
import { RowLine } from "./row-line";
import { serviceTypeMenu } from "./service-type-menu";
import { SongsSwitch } from "./songs-switch";
import { useSongRotation } from "./use-song-rotation";
import type { SongRotationModel } from "./use-song-rotation";
import { useViewSearch } from "./use-view-search";

const styles = StyleSheet.create({
  // Keeps the counts near the names on iPad.
  content: {
    alignSelf: "center",
    maxWidth: Metrics.readableWidth,
    paddingBottom: Spacing.xxxl,
    width: "100%",
  },
  empty: { flexGrow: 1 },
  placeholder: { flexGrow: 1, justifyContent: "center" },
  // Above the keyboard.
  searching: { justifyContent: "flex-start", paddingTop: Spacing.xxxl },
  // Rows draw the card themselves, so the list can recycle them.
  first: {
    borderTopLeftRadius: Radius.card,
    borderTopRightRadius: Radius.card,
  },
  footer: { alignItems: "center", gap: Spacing.md, padding: Spacing.lg },
  header: {
    // Wraps at the largest text sizes.
    columnGap: Spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.xxxl,
    paddingTop: Spacing.lg,
  },
  last: {
    borderBottomLeftRadius: Radius.card,
    borderBottomRightRadius: Radius.card,
  },
  // Stays over the counts when it wraps.
  played: { marginLeft: "auto" },
  row: {
    alignItems: "center",
    backgroundColor: colors.surfaceCard,
    borderCurve: "continuous",
    flexDirection: "row",
    gap: Spacing.md,
    marginHorizontal: Spacing.lg,
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  status: { padding: Spacing.xxxl },
  text: { flex: 1, gap: Spacing.xxs },
});

const spokenCount = (count: number): string => {
  if (count === 0) {
    return "not played yet";
  }
  return count === 1 ? "played once" : `played ${count} times`;
};

const RotationSong = ({
  row,
  timeZone,
  isFirst,
  isLast,
}: {
  row: RotationRow;
  timeZone: string;
  isFirst: boolean;
  isLast: boolean;
}) => {
  const router = useRouter();
  const dates = nearestDates(row, timeZone);
  return (
    <Pressable
      accessibilityHint="Opens the song"
      accessibilityLabel={`${row.title}, ${spokenCount(row.playedCount)}, ${dates}`}
      accessibilityRole="button"
      onPress={() => {
        router.push(songHref(row.songId, row));
      }}
      style={({ pressed }) => [
        styles.row,
        isFirst ? styles.first : null,
        isLast ? styles.last : null,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={`rotation-song-${row.songId}`}
    >
      {isFirst ? null : <RowLine />}
      <View style={styles.text}>
        <AppText font="rowTitle" numberOfLines={2}>
          {row.title}
        </AppText>
        <AppText color={colors.inkSecondary} font="rowDetail" numberOfLines={2}>
          {dates}
        </AppText>
      </View>
      <AppText font="rowTitle" numberOfLines={1} tabular>
        {row.playedCount}
      </AppText>
    </Pressable>
  );
};

/** Names both ends of the row: how far back the count goes, and what it counts. */
const RotationHeader = ({
  rotation: { services, upcomingCount },
  serviceName,
  timeZone,
}: {
  rotation: SongRotation;
  /** Which service this is, when there is more than one to choose from. */
  serviceName: string | undefined;
  timeZone: string;
}) => {
  const earliest = services.slice(upcomingCount).at(-1);
  const since =
    earliest === undefined
      ? null
      : `${serviceName === undefined ? "Since" : "since"} ${formatCalendarDateLabel(earliest.sortDate, timeZone, "monthDay")}`;
  const label =
    [serviceName, since]
      .filter((part) => part !== undefined && part !== null)
      .join(", ") || "Coming up";
  return (
    <View
      accessibilityLabel={`${label}, times played`}
      accessibilityRole="header"
      accessible
      style={styles.header}
      testID="rotation-heading"
    >
      <AppText color={colors.inkSecondary} font="sectionLabel">
        {label}
      </AppText>
      <AppText
        color={colors.inkSecondary}
        font="sectionLabel"
        style={styles.played}
      >
        Played
      </AppText>
    </View>
  );
};

const EarlierServices = ({ model }: { model: SongRotationModel }) => (
  <View style={styles.footer}>
    {model.error === null ? null : (
      <AppText color={colors.inkSecondary} font="meta">
        {`Some services didn’t load. ${failureMessage(model.error)}`}
      </AppText>
    )}
    {model.isPending ? (
      <LoadingOrOffline compact>
        <PillButton
          disabled
          kind="secondary"
          onPress={() => {
            model.showEarlier();
          }}
          title="Loading services"
        />
      </LoadingOrOffline>
    ) : (
      <PillButton
        kind="secondary"
        onPress={() => {
          model.showEarlier();
        }}
        testID="rotation-earlier"
        title="Show earlier"
      />
    )}
  </View>
);

/** What stands in for the songs when there are none to list. */
const RotationPlaceholder = ({ model }: { model: SongRotationModel }) => {
  if (model.isPending) {
    return (
      <View style={styles.status}>
        <ReadStatus error={null} />
      </View>
    );
  }
  return model.error === null ? (
    <EmptyState
      actions={<EarlierServices model={model} />}
      artwork="songs"
      description="Nothing from the last two months or the next two weeks."
      title="No songs"
    />
  ) : (
    <EmptyState
      actions={
        <PillButton
          kind="secondary"
          onPress={() => {
            void model.refresh();
          }}
          title="Try again"
        />
      }
      artwork="alert"
      description={failureMessage(model.error)}
      title="Songs didn’t load"
    />
  );
};

/** Every song played lately at one service type, the most played first. */
export const RotationScreen = () => {
  const model = useSongRotation();
  const pull = usePullToRefresh(model.refresh);
  const refreshControl = <RefreshControl {...pull} />;
  const { rotation, serviceTypeId, serviceTypes, timeZone } = model;
  const { search, searchBar } = useViewSearch("Search songs");
  const rows = (rotation?.rows ?? []).filter(({ title }) =>
    matchesSearchText(search, title)
  );
  const current = serviceTypes.find(({ id }) => id === serviceTypeId);
  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: searchBar,
          unstable_headerRightItems: () => [
            accountHeaderItem(),
            ...serviceTypeMenu(model),
          ],
        }}
      />
      {rotation === null || rows.length === 0 ? (
        <ScrollView
          contentContainerStyle={model.isPending ? null : styles.empty}
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={refreshControl}
        >
          {search === "" ? <SongsSwitch view="rotation" /> : null}
          <View
            style={[
              model.isPending ? null : styles.placeholder,
              search === "" ? null : styles.searching,
            ]}
          >
            {rotation !== null && rotation.rows.length > 0 ? (
              <EmptyState
                artwork="search"
                description="Only songs played lately are here."
                title={`No songs match “${search}”`}
              />
            ) : (
              <RotationPlaceholder model={model} />
            )}
          </View>
        </ScrollView>
      ) : (
        <FlatList
          ListFooterComponent={<EarlierServices model={model} />}
          ListHeaderComponent={
            <>
              {search === "" ? <SongsSwitch view="rotation" /> : null}
              <OfflineNotice />
              <RotationHeader
                rotation={rotation}
                serviceName={
                  serviceTypes.length > 1 ? current?.name : undefined
                }
                timeZone={timeZone}
              />
            </>
          }
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          data={rows}
          initialNumToRender={16}
          keyExtractor={({ songId }) => songId}
          refreshControl={refreshControl}
          renderItem={({ item, index }) => (
            <RotationSong
              isFirst={index === 0}
              isLast={index === rows.length - 1}
              row={item}
              timeZone={timeZone}
            />
          )}
          testID="rotation-list"
        />
      )}
    </>
  );
};

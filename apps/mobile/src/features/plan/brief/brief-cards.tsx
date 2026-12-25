import { briefStartLabel } from "@pcobooster/planning-center-models/plan-brief";
import type {
  BriefItem,
  BriefPosition,
  BriefTeam,
  BriefTime,
} from "@pcobooster/planning-center-models/plan-brief";
import {
  formatDuration,
  formatTimeOfDay,
} from "@pcobooster/planning-center-models/plan-overview";
import type { RemovedSong } from "@pcobooster/planning-center-models/seen-songs";
import {
  removedTimeNotes,
  timeChangeNote,
} from "@pcobooster/planning-center-models/seen-times";
import type { SeenTimes } from "@pcobooster/planning-center-models/seen-times";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { CARD_HEADER_TINT, CardHeader } from "../../../components/card-header";
import { SurfaceCard } from "../../../components/surface-card";
import { AppText } from "../../../design/app-text";
import { colors, tokenColor } from "../../../design/colors";
import { Spacing } from "../../../design/metrics";
import { useIsAccessibilitySize } from "../../../design/use-accessibility-size";
import { useOrgTimeZone } from "../../../lib/environment";
import { displayKey, spokenKey } from "../../../lib/song-keys";
import { RemovedSongs } from "../removed-songs";
import { briefDays, eachKey, openLabel } from "./brief-page";

const TIME_WIDTH = 72;

const styles = StyleSheet.create({
  body: { padding: Spacing.lg },
  fill: { flex: 1, gap: Spacing.xxs },
  position: { flex: 2 },
  people: { flex: 3, gap: Spacing.xxs },
  row: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + Spacing.xxs,
  },
  divided: {
    borderTopColor: colors.hairlineSubtle,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stacked: { alignItems: "stretch", flexDirection: "column", gap: Spacing.xs },
  stackedPart: { gap: Spacing.xxs },
  stackedTimes: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  title: { alignItems: "baseline", flexDirection: "row", gap: Spacing.md },
  titleText: { flex: 1 },
  removed: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  section: {
    backgroundColor: tokenColor("surfaceMuted", CARD_HEADER_TINT),
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
});

/** The column every time of day lines up in, wide enough for the reader's text size. */
const useTimeColumn = () => {
  const { fontScale } = useWindowDimensions();
  return { width: TIME_WIDTH * Math.max(1, fontScale) };
};

/** A card that is still loading, failed, or has nothing in it. */
export const BriefCard = ({
  title,
  summary,
  children,
}: {
  title: string;
  summary?: string | null;
  children: ReactNode;
}) => (
  <SurfaceCard padding="none">
    <CardHeader title={title} summary={summary} />
    {children}
  </SurfaceCard>
);

export const CardBody = ({ children }: { children: ReactNode }) => (
  <View style={styles.body}>{children}</View>
);

const Nothing = ({ children }: { children: string }) => (
  <CardBody>
    <AppText color={colors.inkSecondary} font="rowDetail">
      {children}
    </AppText>
  </CardBody>
);

const TimeRow = ({
  time,
  change,
  divided,
}: {
  time: BriefTime;
  /** "Moved from 7:00 PM", when it did since the reader last looked. */
  change: string | null;
  divided: boolean;
}) => {
  const timeZone = useOrgTimeZone();
  const timeColumn = useTimeColumn();
  const stacked = useIsAccessibilitySize();
  return (
    <View
      accessible
      key={stacked ? "stacked" : "beside"}
      style={[
        styles.row,
        stacked ? styles.stacked : null,
        divided ? styles.divided : null,
      ]}
    >
      <AppText
        font="rowDetail"
        style={stacked ? null : timeColumn}
        tabular
        weight="medium"
      >
        {formatTimeOfDay(time.startsAt, timeZone)}
      </AppText>
      <View style={stacked ? styles.stackedPart : styles.fill}>
        <AppText font="rowDetail">{time.name}</AppText>
        {change === null ? null : (
          <AppText color={colors.statusPendingText} font="meta" tabular>
            {change}
          </AppText>
        )}
        {time.called.length === 0 ? null : (
          <AppText color={colors.inkSecondary} font="meta">
            {time.called.join(", ")}
          </AppText>
        )}
      </View>
    </View>
  );
};

export const BriefTimes = ({
  times,
  seen,
}: {
  times: readonly BriefTime[];
  /** What changed since the reader last looked. */
  seen: SeenTimes;
}) => {
  const timeZone = useOrgTimeZone();
  const days = briefDays(times, timeZone).map((day) => (
    <View key={day.label ?? "day"}>
      {day.label === null ? null : (
        <View style={styles.section}>
          <AppText color={colors.inkSecondary} font="meta" weight="medium">
            {day.label}
          </AppText>
        </View>
      )}
      {day.times.map((time, index) => (
        <TimeRow
          key={time.id}
          change={timeChangeNote(seen[time.id], timeZone)}
          divided={index > 0}
          time={time}
        />
      ))}
    </View>
  ));
  return (
    <>
      {times.length === 0 ? <Nothing>No times yet</Nothing> : days}
      {removedTimeNotes(seen, timeZone).map(({ id, text }) => (
        <AppText
          key={id}
          color={colors.statusPendingText}
          font="meta"
          style={styles.removed}
        >
          {text}
        </AppText>
      ))}
    </>
  );
};

const itemLabel = (item: BriefItem): string =>
  item.key === null
    ? item.title
    : `${item.title}, key ${eachKey(item.key, spokenKey)}`;

const ItemFacts = ({ item }: { item: BriefItem }) => (
  <>
    {item.arrangement === "" ? null : (
      <AppText color={colors.inkSecondary} font="meta">
        {item.arrangement}
      </AppText>
    )}
    {item.sequence.length === 0 ? null : (
      <AppText color={colors.inkSecondary} font="meta">
        {item.sequence.join(", ")}
      </AppText>
    )}
    {item.description === "" ? null : (
      <AppText font="meta">{item.description}</AppText>
    )}
    {item.notes.map((note) => (
      <AppText key={note.id} color={colors.inkSecondary} font="meta">
        <AppText font="meta" weight="medium">
          {note.category}
        </AppText>
        {` ${note.content}`}
      </AppText>
    ))}
  </>
);

const ItemRow = ({
  item,
  change,
  divided,
  onOpen,
}: {
  item: BriefItem;
  /** "Now in A, was G", when the song changed since the reader last looked. */
  change: string | null;
  divided: boolean;
  /** Opens the song's chart; null when it has none to open. */
  onOpen: (() => void) | null;
}) => {
  const timeZone = useOrgTimeZone();
  const timeColumn = useTimeColumn();
  const stacked = useIsAccessibilitySize();
  const layout = stacked ? "stacked" : "beside";
  const start = briefStartLabel(item, timeZone);
  const length = item.length === null ? null : formatDuration(item.length);
  const content = (
    <>
      <View style={stacked ? styles.stackedTimes : timeColumn}>
        {start === null ? null : (
          <AppText color={colors.inkSecondary} font="meta" tabular>
            {start}
          </AppText>
        )}
        {length === null ? null : (
          <AppText color={colors.inkTertiary} font="meta" tabular>
            {length}
          </AppText>
        )}
      </View>
      <View style={stacked ? styles.stackedPart : styles.fill}>
        {item.keyChange === null ? null : (
          <AppText color={colors.statusPendingText} font="meta">
            {item.keyChange}
          </AppText>
        )}
        <View style={stacked ? styles.stackedPart : styles.title}>
          <AppText
            font="rowTitleEmphasized"
            style={stacked ? null : styles.titleText}
          >
            {item.title}
          </AppText>
          {item.key === null ? null : (
            <AppText font="rowTitle" weight="semibold">
              {eachKey(item.key, displayKey)}
            </AppText>
          )}
        </View>
        {change === null ? null : (
          <AppText color={colors.statusPendingText} font="meta">
            {change}
          </AppText>
        )}
        <ItemFacts item={item} />
      </View>
    </>
  );
  const rowStyle = [
    styles.row,
    stacked ? styles.stacked : null,
    divided ? styles.divided : null,
  ];
  return onOpen === null ? (
    <View key={layout} accessible style={rowStyle}>
      {content}
    </View>
  ) : (
    <Pressable
      key={layout}
      accessibilityHint="Opens the chart"
      accessibilityLabel={
        change === null ? itemLabel(item) : `${itemLabel(item)}. ${change}`
      }
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [
        rowStyle,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={`brief-song-${item.id}`}
    >
      {content}
    </Pressable>
  );
};

export const BriefOrder = ({
  order,
  changes,
  removed,
  openChart,
}: {
  order: readonly BriefItem[];
  /** What changed since the reader last looked, by item. */
  changes: ReadonlyMap<string, string>;
  removed: readonly RemovedSong[];
  /** Null while charts are off. */
  openChart: ((itemId: string) => void) | null;
}) => (
  <>
    {order.length === 0 ? (
      <Nothing>Nothing in the order yet</Nothing>
    ) : (
      order.map((item, index) =>
        item.kind === "header" ? (
          <View
            key={item.id}
            accessibilityRole="header"
            accessible
            style={styles.section}
          >
            <AppText font="subheadline" weight="semibold">
              {item.title}
            </AppText>
          </View>
        ) : (
          <ItemRow
            key={item.id}
            divided={index > 0 && order[index - 1]?.kind !== "header"}
            change={changes.get(item.id) ?? null}
            item={item}
            onOpen={
              item.kind === "song" && openChart !== null
                ? () => {
                    openChart(item.id);
                  }
                : null
            }
          />
        )
      )
    )}
    <RemovedSongs songs={removed} style={styles.removed} />
  </>
);

const PositionRow = ({
  position,
  divided,
}: {
  position: BriefPosition;
  divided: boolean;
}) => {
  const stacked = useIsAccessibilitySize();
  return (
    <View
      accessible
      key={stacked ? "stacked" : "beside"}
      style={[
        styles.row,
        stacked ? styles.stacked : null,
        divided ? styles.divided : null,
      ]}
    >
      <AppText
        color={colors.inkSecondary}
        font="rowDetail"
        style={stacked ? null : styles.position}
      >
        {position.name}
      </AppText>
      <View style={stacked ? styles.stackedPart : styles.people}>
        {position.people.map((person) => (
          <AppText key={person.id} font="rowDetail">
            {person.name}
            {person.confirmed ? null : (
              <AppText color={colors.statusPendingText} font="meta">
                {"  not confirmed"}
              </AppText>
            )}
          </AppText>
        ))}
        {position.openCount === 0 ? null : (
          <AppText color={colors.statusDeclinedText} font="rowDetail">
            {openLabel(position.openCount)}
          </AppText>
        )}
      </View>
    </View>
  );
};

export const BriefTeams = ({ teams }: { teams: readonly BriefTeam[] }) =>
  teams.length === 0 ? (
    <BriefCard title="Team">
      <Nothing>No one is scheduled yet</Nothing>
    </BriefCard>
  ) : (
    teams.map((team) => (
      <BriefCard key={team.id} title={team.name}>
        {team.positions.map((position, index) => (
          <PositionRow
            key={position.id}
            divided={index > 0}
            position={position}
          />
        ))}
      </BriefCard>
    ))
  );

import { Button, HStack, Image, Section, VStack } from "@expo/ui/swift-ui";
import {
  background,
  foregroundStyle,
  frame,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import type { SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import type { SFSymbol } from "sf-symbols-typescript";

import { Glyph } from "../../../components/glyph";
import { PersonAvatar } from "../../../components/person-avatar";
import { RowContextMenu } from "../../../components/row-context-menu";
import {
  SwipeActionButton,
  SwipeActionContainer,
} from "../../../components/swipe-action";
import { AppText } from "../../../design/app-text";
import {
  colors,
  resolvedTokenColor,
  useColorVariant,
} from "../../../design/colors";
import { Spacing } from "../../../design/metrics";
import { useAccessibilityTextSize } from "../../../design/text-size";
import { NativeLabel } from "../native-label";
import { isPlaceholderId } from "../placeholder-ids";
import {
  endClock,
  peopleAtTime,
  previewNames,
  rowAssignments,
  timeKindLine,
  timeRangeLabel,
  timeTitle,
} from "./logic";
import { timeTint } from "./time-colors";

const styles = StyleSheet.create({
  assigned: { alignItems: "center", flexDirection: "row", gap: 8 },
  details: { flex: 1, gap: 4 },
  detailsStacked: { gap: 4 },
  // A ring in the card's color keeps overlapping initials apart.
  face: { backgroundColor: colors.surfaceCard, borderRadius: 14, padding: 2 },
  mark: { borderRadius: 999, width: 3 },
  markStacked: { borderRadius: 999, height: 3, width: 40 },
  more: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    height: 24,
    justifyContent: "center",
    minWidth: 24,
    paddingHorizontal: 6,
  },
  clock: { alignItems: "flex-end", width: 74 },
  overlap: { marginLeft: -8 },
});

const TimeRowContent = ({
  time,
  groups,
  zone,
  onOpen,
}: {
  time: PlanTime;
  groups: TeamPositionGroup[];
  zone: string;
  onOpen: () => void;
}) => {
  const people = peopleAtTime(time.id, groups);
  const summary = rowAssignments(time, groups);
  const end = endClock(time, zone);
  const stacked = useAccessibilityTextSize();
  return (
    <Pressable
      testID={`time-row-${time.id}`}
      accessibilityRole="button"
      onPress={onOpen}
      disabled={isPlaceholderId(time.id)}
      style={{
        flexDirection: stacked ? "column" : "row",
        backgroundColor: colors.surfaceCard,
        gap: 12,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        opacity: isPlaceholderId(time.id) ? 0.55 : 1,
      }}
    >
      <View style={stacked ? null : styles.clock}>
        <AppText font="rowTitle" tabular>
          {formatTimeOfDay(time.startsAt, zone)}
        </AppText>
        {end === null ? null : (
          <AppText font="rowDetail" tabular color={colors.inkSecondary}>
            {end}
          </AppText>
        )}
      </View>
      <View
        style={[
          stacked ? styles.markStacked : styles.mark,
          { backgroundColor: timeTint(time) },
        ]}
      />
      <View style={stacked ? styles.detailsStacked : styles.details}>
        <View style={{ gap: 2 }}>
          <AppText font="rowTitleEmphasized">{timeTitle(time)}</AppText>
          <AppText font="rowDetail" color={colors.inkSecondary}>
            {timeKindLine(time)}
          </AppText>
        </View>
        <View style={styles.assigned}>
          {summary === null ? null : (
            <Glyph symbol="people" size={13} color={colors.inkTertiary} />
          )}
          <AppText
            font="meta"
            color={colors.inkSecondary}
            style={{ flexShrink: 1 }}
          >
            {summary ?? "No teams assigned"}
          </AppText>
          {/* Large text needs the whole line for who it is for. */}
          {stacked || people.length === 0 ? null : (
            <View style={{ flexDirection: "row" }}>
              {people.slice(0, 3).map((person, index) => (
                <View
                  key={person.planPersonId}
                  style={[styles.face, index === 0 ? null : styles.overlap]}
                >
                  <PersonAvatar
                    name={person.name}
                    photoUrl={person.photoThumbnailUrl}
                    size="small"
                  />
                </View>
              ))}
              {people.length <= 3 ? null : (
                <View style={[styles.face, styles.overlap]}>
                  <View style={styles.more}>
                    <AppText
                      allowFontScaling={false}
                      font="caption2"
                      color={colors.inkSecondary}
                    >
                      +{people.length - 3}
                    </AppText>
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
};

const destructive = { role: "destructive" } as const;
const kindSymbols = {
  service: "calendar",
  rehearsal: "music.mic",
  other: "clock",
} as const satisfies Record<PlanTime["timeType"], SFSymbol>;

/** The long-press preview: name, type and range in the org zone, who it's for, who serves. */
const TimePreview = ({
  time,
  groups,
  zone,
}: {
  time: PlanTime;
  groups: TeamPositionGroup[];
  zone: string;
}) => {
  const variant = useColorVariant();
  const people = peopleAtTime(time.id, groups);
  return (
    <VStack
      alignment="leading"
      spacing={12}
      modifiers={[
        padding({ all: 16 }),
        frame({ width: 320, alignment: "leading" }),
        background(resolvedTokenColor("surfaceCard", variant)),
      ]}
    >
      <HStack spacing={12}>
        <Image
          systemName={kindSymbols[time.timeType]}
          modifiers={[
            frame({ width: 36, height: 36 }),
            foregroundStyle(resolvedTokenColor("ink", variant)),
          ]}
        />
        <VStack alignment="leading" spacing={2}>
          <NativeLabel font="cardTitle">{timeTitle(time)}</NativeLabel>
          <NativeLabel font="rowDetail" color="inkSecondary">
            {timeKindLine(time)}
          </NativeLabel>
        </VStack>
      </HStack>
      <NativeLabel font="rowDetail" tabular>
        {timeRangeLabel(time, zone)}
      </NativeLabel>
      <NativeLabel font="rowDetail" color="inkSecondary">
        {rowAssignments(time, groups) ?? "No teams assigned"}
      </NativeLabel>
      {people.length === 0 ? null : (
        <NativeLabel font="meta" color="inkSecondary">
          {previewNames(people.map((person) => person.name))}
        </NativeLabel>
      )}
    </VStack>
  );
};

export const TimeRow = ({
  time,
  groups,
  zone,
  canChange,
  canAdd,
  onOpen,
  onDuplicate,
  onDelete,
}: {
  time: PlanTime;
  groups: TeamPositionGroup[];
  zone: string;
  canChange: boolean;
  canAdd: boolean;
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) => {
  const swipe = useRef<SwipeableMethods>(null);
  const saved = !isPlaceholderId(time.id);
  return (
    <ReanimatedSwipeable
      ref={swipe}
      enabled={canChange}
      overshootRight={false}
      renderRightActions={(progress) => (
        <SwipeActionContainer progress={progress}>
          <SwipeActionButton
            testID={`time-swipe-delete-${time.id}`}
            title="Delete"
            symbol="delete"
            tint={colors.destructive}
            onPress={() => {
              swipe.current?.close();
              onDelete();
            }}
          />
        </SwipeActionContainer>
      )}
    >
      <RowContextMenu
        preview={<TimePreview time={time} groups={groups} zone={zone} />}
        items={
          saved ? (
            <>
              <Button
                label={canChange ? "Edit time" : "View time"}
                systemImage={canChange ? "square.and.pencil" : "eye"}
                onPress={onOpen}
              />
              {canAdd ? (
                <Button
                  label="Duplicate"
                  systemImage="doc.on.doc"
                  onPress={onDuplicate}
                />
              ) : null}
              {canChange ? (
                <Section>
                  <Button
                    {...destructive}
                    label="Delete time"
                    systemImage="trash"
                    onPress={onDelete}
                  />
                </Section>
              ) : null}
            </>
          ) : null
        }
      >
        <TimeRowContent
          time={time}
          groups={groups}
          zone={zone}
          onOpen={onOpen}
        />
      </RowContextMenu>
    </ReanimatedSwipeable>
  );
};

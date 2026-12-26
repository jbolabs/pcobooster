import { rosterConflictLabel } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  DeclinedPositionPerson,
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import {
  countUsuallyOpen,
  isUsuallyLeftOpen,
  usuallyOpenPart,
} from "@pcobooster/planning-center-models/usual-staffing";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";

import { CARD_HEADER_TINT } from "../../components/card-header";
import { DashedCircle } from "../../components/dashed-circle";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { StatusDot } from "../../components/status-dot";
import { SurfaceColorProvider } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors, tokenColor } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { scheduleStatusLabel } from "../../design/status";
import { useAccessibilityTextSize } from "../../design/text-size";
import { positionSymbol } from "./position-symbol";
import { filled, isTemporary, openSlots, personStatus } from "./roster";

const SYMBOL_WIDTH = 22;
const SECTION_RADIUS = 26;
const PRESSED_OPACITY = 0.5;
const LIST_SEPARATOR = tokenColor("hairline", 0.48);
const styles = StyleSheet.create({
  fills: { flex: 1 },
  notify: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget + Spacing.xs,
    paddingHorizontal: Spacing.lg,
  },
  openCircle: {
    alignItems: "center",
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  personRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: Spacing.sm + 2,
  },
  /** Beside its position's name, a person needs no gutter of their own on the left. */
  personBeside: { paddingLeft: Spacing.xs },
  /** Under the name, people line up with its text. */
  personUnder: { paddingLeft: Spacing.lg + SYMBOL_WIDTH + Spacing.sm + 2 },
  /** Who serves reads beside the position, or under it at large text sizes. */
  position: {
    alignItems: "flex-start",
    flexDirection: "row",
    paddingVertical: Spacing.xxs,
  },
  positionName: {
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.xs,
    width: "43%",
  },
  positionStacked: { alignItems: "stretch", flexDirection: "column" },
  rowPress: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm + 2,
    paddingHorizontal: Spacing.lg,
  },
  section: {
    backgroundColor: colors.surfaceCard,
    borderCurve: "continuous",
    borderRadius: SECTION_RADIUS,
    overflow: "hidden",
  },
  send: { justifyContent: "center", minHeight: Metrics.minimumTapTarget },
  symbolColumn: { alignItems: "center", width: SYMBOL_WIDTH },
});

/** People nobody has emailed yet; Planning Center sends those emails. */
export const NotifyBanner = ({
  count,
  onSend,
}: {
  count: number;
  onSend?: () => void;
}) => (
  <View style={styles.notify}>
    <StatusDot tone="pending" size={8} />
    <AppText font="rowTitle" style={{ flex: 1 }} tabular>
      {count === 1
        ? "1 person hasn’t been notified"
        : `${count} people haven’t been notified`}
    </AppText>
    {onSend === undefined ? null : (
      <Pressable
        accessibilityLabel="Send scheduling emails in Planning Center"
        accessibilityRole="button"
        hitSlop={{ left: Spacing.lg, right: Spacing.lg }}
        onPress={onSend}
        style={({ pressed }) => [
          styles.send,
          pressed ? { opacity: PRESSED_OPACITY } : null,
        ]}
      >
        <AppText color={colors.inkFill} font="rowTitle" weight="medium">
          Send
        </AppText>
      </Pressable>
    )}
  </View>
);

// MARK: Rows

const RowPressable = ({
  children,
  tinted = false,
  minHeight,
  onPress,
  accessibilityLabel,
  style,
}: {
  children: ReactNode;
  minHeight: number;
  style?: StyleProp<ViewStyle>;
  /** The team's name row, tinted like every card header. */
  tinted?: boolean;
  accessibilityLabel?: string;
  /** Left out when there is nothing to open. */
  onPress?: () => void;
}) => (
  <Pressable
    accessibilityRole={onPress === undefined ? "text" : "button"}
    disabled={onPress === undefined}
    accessibilityLabel={accessibilityLabel}
    onPress={onPress}
    style={({ pressed }) => [
      styles.rowPress,
      { minHeight },
      style,
      tinted
        ? { backgroundColor: tokenColor("surfaceMuted", CARD_HEADER_TINT) }
        : null,
      pressed ? { backgroundColor: colors.surfaceHighlight } : null,
    ]}
  >
    {children}
  </Pressable>
);

const TeamHeader = ({
  group,
  collapsed,
  onToggle,
}: {
  group: TeamPositionGroup;
  collapsed: boolean;
  onToggle: () => void;
}) => (
  <RowPressable onPress={onToggle} minHeight={Metrics.minimumTapTarget} tinted>
    <View style={styles.symbolColumn}>
      <Glyph
        symbol={positionSymbol(group.teamName, group.teamName)}
        size={18}
        pointSize={17}
        color={colors.inkSecondary}
      />
    </View>
    <AppText font="headline" numberOfLines={1} style={{ flex: 1 }}>
      {group.teamName}
    </AppText>
    <Glyph
      symbol={collapsed ? "chevronRight" : "chevronDown"}
      size={13}
      width={13}
      height={8}
      color={colors.inkTertiary}
      weight="semibold"
    />
  </RowPressable>
);

const PositionRow = ({
  group,
  position,
  onOpen,
}: {
  group: TeamPositionGroup;
  position: TeamPosition;
  /** Opens the people who could serve it. */
  onOpen?: () => void;
}) => {
  const stacked = useAccessibilityTextSize();
  const total = filled(position) + openSlots(position);
  return (
    <RowPressable
      accessibilityLabel={`${position.name}, ${filled(position)} of ${total} filled`}
      minHeight={Metrics.minimumTapTarget}
      onPress={onOpen}
      style={stacked ? null : styles.positionName}
    >
      <View style={styles.symbolColumn}>
        <Glyph
          symbol={positionSymbol(position.name, group.teamName)}
          size={20}
          pointSize={15}
          color={colors.inkSecondary}
        />
      </View>
      <AppText
        font="rowTitle"
        numberOfLines={2}
        style={[
          styles.fills,
          isTemporary(position) ? { fontStyle: "italic" } : null,
        ]}
      >
        {position.name}
      </AppText>
    </RowPressable>
  );
};

/** Where a person's row starts: beside the position, or under its name at large text sizes. */
const usePersonRowStyle = () =>
  useAccessibilityTextSize() ? styles.personUnder : styles.personBeside;

const PersonRow = ({
  person,
  conflict,
  onPress,
}: {
  person: FilledPositionPerson;
  /** Why they may not make it, under their name. */
  conflict: RosterConflict | undefined;
  onPress: () => void;
}) => {
  const rowStyle = usePersonRowStyle();
  const status = personStatus(person);
  const declined = status === "declined";
  const warning = conflict === undefined ? null : rosterConflictLabel(conflict);
  return (
    <RowPressable
      onPress={onPress}
      minHeight={Metrics.minimumTapTarget}
      style={rowStyle}
      accessibilityLabel={[
        person.name,
        `Status: ${scheduleStatusLabel[status]}`,
        ...(warning === null ? [] : [warning]),
      ].join(", ")}
    >
      <View style={styles.personRow}>
        <PersonAvatar
          name={person.name}
          photoUrl={person.photoThumbnailUrl}
          status={status}
        />
        <View style={{ flex: 1 }}>
          <AppText
            font="rowTitle"
            color={declined ? colors.inkSecondary : colors.ink}
            numberOfLines={1}
            style={declined ? { textDecorationLine: "line-through" } : null}
          >
            {person.name}
          </AppText>
          {warning === null ? null : (
            <AppText font="meta" color={colors.statusPendingText}>
              {warning}
            </AppText>
          )}
        </View>
      </View>
    </RowPressable>
  );
};

/** Someone who said no and hasn't been covered; opens the people who could. */
const DeclinedRow = ({
  person,
  onPress,
}: {
  person: DeclinedPositionPerson;
  onPress?: () => void;
}) => (
  <RowPressable
    onPress={onPress}
    minHeight={Metrics.minimumTapTarget}
    style={usePersonRowStyle()}
    accessibilityLabel={
      onPress === undefined
        ? `${person.name}, declined`
        : `${person.name}, declined. Choose a replacement`
    }
  >
    <View style={styles.personRow}>
      <PersonAvatar
        name={person.name}
        photoUrl={person.photoThumbnailUrl}
        status="declined"
      />
      <AppText
        font="rowTitle"
        color={colors.inkSecondary}
        numberOfLines={1}
        style={[styles.fills, { textDecorationLine: "line-through" }]}
      >
        {person.name}
      </AppText>
      {onPress === undefined ? null : (
        <Glyph symbol="addPerson" size={16} color={colors.inkSecondary} />
      )}
    </View>
  </RowPressable>
);

const openLabel = (open: number): string => {
  if (open === 0) {
    return "No one yet";
  }
  return open === 1 ? "Open" : `${open} open`;
};

const OpenRow = ({
  open,
  pressing,
  onPress,
}: {
  open: number;
  /** Close enough to the service that an empty spot is a problem. */
  pressing: boolean;
  onPress?: () => void;
}) => {
  const isProblem = open > 0 && pressing;
  const color = isProblem ? colors.statusDeclinedText : colors.inkSecondary;
  return (
    <RowPressable
      onPress={onPress}
      minHeight={Metrics.minimumTapTarget}
      style={usePersonRowStyle()}
    >
      <View style={styles.personRow}>
        <View style={styles.openCircle}>
          <View style={StyleSheet.absoluteFill}>
            <DashedCircle
              size={32}
              lineWidth={1}
              dash={3}
              gap={2.5}
              color={
                isProblem
                  ? tokenColor("statusDeclined", 0.55)
                  : colors.inkTertiary
              }
            />
          </View>
          {onPress === undefined ? null : (
            <Glyph symbol="addPerson" size={14} color={color} />
          )}
        </View>
        <AppText font="rowTitle" color={color} tabular numberOfLines={1}>
          {openLabel(open)}
        </AppText>
      </View>
    </RowPressable>
  );
};

const PositionDivider = () => (
  <Hairline inset={Spacing.lg} thickness={1} color={LIST_SEPARATOR} overlap />
);

/** One position with everyone on it, who said no, and what is still open. */
const PositionSection = ({
  group,
  position,
  isFirst,
  conflicts,
  pressing,
  onPerson,
  onOpen,
  canSchedule,
}: {
  group: TeamPositionGroup;
  position: TeamPosition;
  /** The tinted edge above the first row already divides it. */
  isFirst: boolean;
  /** People who may not make it, by person id. */
  conflicts: ReadonlyMap<string, RosterConflict>;
  /** Close enough to the service that an empty spot is a problem. */
  pressing: boolean;
  onPerson: (person: FilledPositionPerson, position: TeamPosition) => void;
  onOpen: (position: TeamPosition) => void;
  canSchedule: boolean;
}) => {
  const stacked = useAccessibilityTextSize();
  const people = position.filledPeople ?? [];
  const declined = position.declinedPeople ?? [];
  const open = Math.max(0, openSlots(position) - declined.length);
  const choose = canSchedule
    ? () => {
        onOpen(position);
      }
    : undefined;
  return (
    <>
      {isFirst ? null : <PositionDivider />}
      <View
        key={stacked ? "stacked" : "beside"}
        style={[styles.position, stacked ? styles.positionStacked : null]}
      >
        <PositionRow group={group} position={position} onOpen={choose} />
        <View style={stacked ? null : styles.fills}>
          {people.map((person) => (
            <PersonRow
              key={person.personId ?? person.id}
              person={person}
              conflict={conflicts.get(person.personId ?? "")}
              onPress={() => {
                onPerson(person, position);
              }}
            />
          ))}
          {declined.map((person) => (
            <DeclinedRow
              key={person.planPersonId}
              person={person}
              onPress={choose}
            />
          ))}
          {open > 0 || people.length + declined.length === 0 ? (
            <OpenRow open={open} pressing={pressing} onPress={choose} />
          ) : null}
        </View>
      </View>
    </>
  );
};

/** Opens the spots recent plans left open too, listed under it so nothing above moves. */
const UsuallyOpenRow = ({
  count,
  expanded,
  onToggle,
}: {
  count: number;
  expanded: boolean;
  onToggle: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ expanded }}
    onPress={onToggle}
    style={({ pressed }) => [
      styles.rowPress,
      { minHeight: Metrics.minimumTapTarget },
      pressed ? { backgroundColor: colors.surfaceHighlight } : null,
    ]}
    testID="lineup-usually-open"
  >
    <AppText
      font="meta"
      color={colors.inkSecondary}
      tabular
      style={{ flex: 1 }}
    >
      {`${count} usually left open`}
    </AppText>
    <Glyph
      symbol={expanded ? "chevronDown" : "chevronRight"}
      size={13}
      width={13}
      height={8}
      color={colors.inkTertiary}
      weight="semibold"
    />
  </Pressable>
);

export const TeamSection = ({
  group,
  collapsed,
  onToggle,
  ...rows
}: {
  collapsed: boolean;
  onToggle: () => void;
} & Omit<ComponentProps<typeof PositionSection>, "isFirst" | "position">) => {
  const [showsUsuallyOpen, setShowsUsuallyOpen] = useState(false);
  const positions = group.positions.filter(
    (position) => !isUsuallyLeftOpen(position)
  );
  const usuallyOpen = group.positions.flatMap(
    (position) => usuallyOpenPart(position) ?? []
  );
  return (
    <SurfaceColorProvider value="surfaceCard">
      <View style={styles.section}>
        <TeamHeader group={group} collapsed={collapsed} onToggle={onToggle} />
        {collapsed ? null : (
          <>
            {positions.map((position, index) => (
              <PositionSection
                key={position.id}
                group={group}
                position={position}
                isFirst={index === 0}
                {...rows}
              />
            ))}
            {usuallyOpen.length === 0 ? null : (
              <>
                {positions.length === 0 ? null : <PositionDivider />}
                <UsuallyOpenRow
                  count={countUsuallyOpen(group.positions)}
                  expanded={showsUsuallyOpen}
                  onToggle={() => {
                    setShowsUsuallyOpen(!showsUsuallyOpen);
                  }}
                />
              </>
            )}
            {showsUsuallyOpen
              ? usuallyOpen.map((position) => (
                  <PositionSection
                    key={position.id}
                    group={group}
                    position={position}
                    isFirst={false}
                    {...rows}
                    // Recent plans did without them too.
                    pressing={false}
                  />
                ))
              : null}
          </>
        )}
      </View>
    </SurfaceColorProvider>
  );
};

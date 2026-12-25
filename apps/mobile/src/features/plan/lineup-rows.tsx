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

import { CARD_HEADER_TINT } from "../../components/card-header";
import { DashedCircle } from "../../components/dashed-circle";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { StatusDot } from "../../components/status-dot";
import { SurfaceColorProvider } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors, tokenColor } from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { Metrics, Spacing } from "../../design/metrics";
import { scheduleStatusLabel } from "../../design/status";
import { useAccessibilityTextSize } from "../../design/text-size";
import { positionSymbol } from "./position-symbol";
import {
  canAddSlot,
  canRemoveSlot,
  filled,
  isTemporary,
  listFormat,
  openSlots,
  personStatus,
  staffing,
} from "./roster";
import type { LineupFocus } from "./roster";

type OpenSlotActions = (position: TeamPosition) => void;
const SYMBOL_WIDTH = 22;
const PERSON_INSET = SYMBOL_WIDTH + Spacing.md - 2;
const LIST_MARGIN = 16;
const SECTION_RADIUS = 26;
const LIST_SEPARATOR = tokenColor("hairline", 0.48);
const styles = StyleSheet.create({
  list: {
    gap: Spacing.md,
    paddingHorizontal: LIST_MARGIN,
    paddingTop: Spacing.xs,
  },
  notify: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs + 15,
  },
  notifyText: { gap: Spacing.xxs },
  notifyIcon: {
    alignItems: "center",
    backgroundColor: tokenColor("statusPending", 0.13),
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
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
    gap: Spacing.md,
    paddingLeft: PERSON_INSET,
  },
  // Rows hold 6 points around an avatar; this evens the space above and below people.
  position: { paddingBottom: Spacing.xs + 2 },
  pill: {
    alignItems: "center",
    borderColor: colors.hairline,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 6,
    minHeight: 28,
    paddingHorizontal: Spacing.md,
  },
  rowPress: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md - 2,
    paddingHorizontal: Spacing.lg,
  },
  section: {
    backgroundColor: colors.surfaceCard,
    borderCurve: "continuous",
    borderRadius: SECTION_RADIUS,
    overflow: "hidden",
  },
  segmentBar: { paddingBottom: Spacing.sm, paddingHorizontal: Spacing.lg },
  slotCount: {
    alignItems: "flex-end",
    justifyContent: "center",
    minHeight: Metrics.minimumTapTarget,
    minWidth: Metrics.minimumTapTarget,
  },
  stacked: { alignItems: "flex-start", flexDirection: "column" },
  staffing: { flexDirection: "row", flexWrap: "wrap" },
  staffingItem: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: Spacing.xs + 2,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.md,
  },
  symbolColumn: { alignItems: "center", width: SYMBOL_WIDTH },
});

// MARK: Summary

const focusLabels: Record<LineupFocus, string> = {
  open: "Open",
  declined: "Declined",
  pending: "Pending",
  confirmed: "Confirmed",
};
/** What still needs someone comes first. */
const focusOrder = [
  "open",
  "declined",
  "pending",
  "confirmed",
] as const satisfies readonly LineupFocus[];

const StaffingMark = ({
  focus,
  count,
}: {
  focus: LineupFocus;
  count: number;
}) =>
  focus === "open" ? (
    <DashedCircle
      size={9}
      lineWidth={1.2}
      dash={2}
      gap={1.5}
      color={count > 0 ? colors.statusDeclined : colors.inkTertiary}
    />
  ) : (
    <StatusDot tone={focus} size={8} />
  );

/** The plan's counts. Tapping one narrows the lineup to it; tapping it again shows everyone. */
export const StaffingStrip = ({
  groups,
  focus,
  onFocus,
}: {
  groups: readonly TeamPositionGroup[];
  focus: LineupFocus | null;
  onFocus: (focus: LineupFocus | null) => void;
}) => {
  const counts = staffing(groups);
  return (
    <View style={styles.staffing}>
      {focusOrder
        .filter((name) => name !== "declined" || counts.declined > 0)
        .map((name) => {
          const selected = focus === name;
          return (
            <Pressable
              key={name}
              accessibilityLabel={`${counts[name]} ${focusLabels[name]}`}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: counts[name] === 0 }}
              disabled={counts[name] === 0}
              onPress={() => {
                playHaptic("selection");
                onFocus(selected ? null : name);
              }}
              style={({ pressed }) => [
                styles.staffingItem,
                selected || pressed
                  ? { backgroundColor: colors.surfaceHighlight }
                  : null,
              ]}
              testID={`lineup-focus-${name}`}
            >
              <StaffingMark count={counts[name]} focus={name} />
              <AppText
                font="footnote"
                weight="semibold"
                tabular
                numberOfLines={1}
              >
                {counts[name]}
              </AppText>
              <AppText
                font="footnote"
                color={selected ? colors.ink : colors.inkSecondary}
                numberOfLines={1}
              >
                {focusLabels[name]}
              </AppText>
            </Pressable>
          );
        })}
    </View>
  );
};

export const NotifyBanner = ({
  names,
  onSend,
}: {
  names: string[];
  onSend?: () => void;
}) => {
  const isStacked = useAccessibilityTextSize();
  return (
    <View style={[styles.notify, isStacked ? styles.stacked : null]}>
      <View style={styles.notifyIcon}>
        <Glyph
          symbol="mail"
          size={23}
          height={20}
          color={colors.statusPendingText}
        />
      </View>
      <View
        style={isStacked ? styles.notifyText : [styles.notifyText, { flex: 1 }]}
      >
        <AppText font="rowTitleEmphasized">
          {names.length === 1
            ? "1 person hasn’t been notified"
            : `${names.length} people haven’t been notified`}
        </AppText>
        <AppText font="meta" color={colors.inkSecondary} numberOfLines={2}>
          {listFormat(names)}
        </AppText>
      </View>
      {onSend === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={onSend}
          accessibilityLabel="Send scheduling emails in Planning Center"
          style={({ pressed }) => [
            styles.pill,
            pressed ? { backgroundColor: colors.surfaceHighlight } : null,
          ]}
        >
          <Glyph symbol="openExternal" size={13} color={colors.ink} />
          <AppText font="subheadline" weight="medium" numberOfLines={1}>
            Send
          </AppText>
        </Pressable>
      )}
    </View>
  );
};

// MARK: Rows

/** "1/2": filled of wanted. Tapping it adds or removes an open spot. */
const SlotCount = ({
  position,
  onSlots,
  canSchedule,
}: {
  position: TeamPosition;
  onSlots: (position: TeamPosition) => void;
  canSchedule: boolean;
}) => {
  const canChange =
    canSchedule && (canAddSlot(position) || canRemoveSlot(position));
  const total = filled(position) + openSlots(position);
  return (
    <Pressable
      accessibilityHint={canChange ? "Adds or removes an open spot" : undefined}
      accessibilityLabel={`${position.name}, ${filled(position)} of ${total} filled`}
      accessibilityRole={canChange ? "button" : "text"}
      disabled={!canChange}
      hitSlop={{ right: Spacing.lg }}
      onPress={() => {
        onSlots(position);
      }}
      style={({ pressed }) => [
        styles.slotCount,
        pressed ? { opacity: 0.5 } : null,
      ]}
      testID={`lineup-slots-${position.id}`}
    >
      <AppText
        font="footnote"
        weight="medium"
        tabular
        // Ink marks a count that can be changed; a quiet one only reports.
        color={canChange ? colors.ink : colors.inkSecondary}
        numberOfLines={1}
      >
        {`${filled(position)}/${total}`}
      </AppText>
    </Pressable>
  );
};

const RowPressable = ({
  children,
  tinted = false,
  minHeight,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  minHeight: number;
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
  onSlots,
  onOpen,
  canSchedule,
}: {
  group: TeamPositionGroup;
  position: TeamPosition;
  onSlots: OpenSlotActions;
  onOpen?: () => void;
  canSchedule: boolean;
}) => (
  <RowPressable onPress={onOpen} minHeight={Metrics.minimumTapTarget}>
    <View style={styles.symbolColumn}>
      <Glyph
        symbol={positionSymbol(position.name, group.teamName)}
        size={20}
        pointSize={15}
        color={colors.inkSecondary}
      />
    </View>
    <AppText
      font="rowTitleEmphasized"
      numberOfLines={2}
      style={[
        { flex: 1 },
        isTemporary(position) ? { fontStyle: "italic" } : null,
      ]}
    >
      {position.name}
    </AppText>
    <SlotCount
      position={position}
      onSlots={onSlots}
      canSchedule={canSchedule}
    />
  </RowPressable>
);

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
  const status = personStatus(person);
  const declined = status === "declined";
  const warning = conflict === undefined ? null : rosterConflictLabel(conflict);
  return (
    <RowPressable
      onPress={onPress}
      minHeight={Metrics.minimumTapTarget}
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
        style={{ flex: 1, textDecorationLine: "line-through" }}
      >
        {person.name}
      </AppText>
      {onPress === undefined ? null : (
        <Glyph symbol="addPerson" size={16} color={colors.statusDeclinedText} />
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

const OpenRow = ({ open, onPress }: { open: number; onPress?: () => void }) => (
  <RowPressable onPress={onPress} minHeight={Metrics.minimumTapTarget}>
    <View style={styles.personRow}>
      <View style={styles.openCircle}>
        <View style={StyleSheet.absoluteFill}>
          <DashedCircle
            size={32}
            lineWidth={1}
            dash={3}
            gap={2.5}
            color={
              open > 0 ? tokenColor("statusDeclined", 0.55) : colors.inkTertiary
            }
          />
        </View>
        {onPress === undefined ? null : (
          <Glyph
            symbol="addPerson"
            size={14}
            color={open > 0 ? colors.statusDeclinedText : colors.inkSecondary}
          />
        )}
      </View>
      <AppText
        font="rowDetail"
        weight={open > 0 ? "medium" : undefined}
        color={open > 0 ? colors.statusDeclinedText : colors.inkSecondary}
        tabular
        numberOfLines={1}
      >
        {openLabel(open)}
      </AppText>
    </View>
  </RowPressable>
);

const PositionDivider = () => (
  <Hairline
    inset={Spacing.lg + PERSON_INSET}
    trailing={Spacing.lg}
    thickness={1}
    color={LIST_SEPARATOR}
    overlap
  />
);

/** One position with everyone on it, who said no, and what is still open. */
const PositionSection = ({
  group,
  position,
  isFirst,
  conflicts,
  onSlots,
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
  onSlots: OpenSlotActions;
  onPerson: (person: FilledPositionPerson, position: TeamPosition) => void;
  onOpen: (position: TeamPosition) => void;
  canSchedule: boolean;
}) => {
  const people = position.filledPeople ?? [];
  const declined = position.declinedPeople ?? [];
  const open = Math.max(0, openSlots(position) - declined.length);
  const choose = canSchedule
    ? () => {
        onOpen(position);
      }
    : undefined;
  return (
    <View style={styles.position}>
      {isFirst ? null : <PositionDivider />}
      <PositionRow
        group={group}
        position={position}
        onSlots={onSlots}
        onOpen={choose}
        canSchedule={canSchedule}
      />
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
        <OpenRow open={open} onPress={choose} />
      ) : null}
    </View>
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
  focused,
  onToggle,
  ...rows
}: {
  collapsed: boolean;
  /** Narrowed to one of the counts, which leave out spots usually left open. */
  focused: boolean;
  onToggle: () => void;
} & Omit<ComponentProps<typeof PositionSection>, "isFirst" | "position">) => {
  const [showsUsuallyOpen, setShowsUsuallyOpen] = useState(false);
  const positions = group.positions.filter(
    (position) => !isUsuallyLeftOpen(position)
  );
  const usuallyOpen = focused
    ? []
    : group.positions.flatMap((position) => usuallyOpenPart(position) ?? []);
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
                  />
                ))
              : null}
          </>
        )}
      </View>
    </SurfaceColorProvider>
  );
};

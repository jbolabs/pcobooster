import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { summarizeCandidateSchedule } from "@pcobooster/planning-center-models/candidate-summary";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import { positionFromLabel } from "@pcobooster/planning-center-models/plan-assignment-labels";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { DashedCircle } from "../../components/dashed-circle";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { SectionHeader } from "../../components/section-header";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";
import { useOrgTimeZone } from "../../lib/environment";
import { TirednessMeter } from "../assign/candidate-row";
import { tirednessPresentation } from "../assign/presentation";
import { EditorSheet } from "./editor-sheet";
import type { LineupWeek } from "./lineup-weeks";
import { useAddLineup } from "./use-add-lineup";
import type { LineupPick } from "./use-add-lineup";

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: 60,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
  },
  check: { alignItems: "center", width: 16 },
  choice: { paddingLeft: Spacing.lg + Spacing.md },
  open: {
    alignItems: "center",
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  /** Starts where the text inside the cards does. */
  weekLabel: { paddingHorizontal: Spacing.lg },
});

const PersonContent = ({
  person,
  caption,
  captionColor = colors.inkSecondary,
}: {
  person: PersonWithAvailability;
  caption: string;
  captionColor?: typeof colors.inkSecondary;
}) => {
  const tiredness = tirednessPresentation(person.tiredness);
  const isStacked = useAccessibilityTextSize();
  const meter =
    tiredness === undefined ? null : (
      <TirednessMeter tiredness={tiredness} grows={isStacked} />
    );
  return (
    <>
      <PersonAvatar
        name={person.fullName}
        photoUrl={person.photoThumbnailUrl}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText font="rowTitleEmphasized" numberOfLines={isStacked ? 2 : 1}>
          {person.fullName}
        </AppText>
        <AppText
          font="meta"
          color={captionColor}
          numberOfLines={isStacked ? undefined : 2}
        >
          {caption}
        </AppText>
        {isStacked ? meter : null}
      </View>
      {isStacked ? null : meter}
    </>
  );
};

/** One person who could take the seat, with a preference it goes against or when they last served. */
export const ChoiceRow = ({
  person,
  date,
  chosen,
  onPress,
}: {
  person: PersonWithAvailability;
  date: Date;
  /** Left out where a press chooses at once, so there is nothing to tick. */
  chosen?: boolean;
  onPress: () => void;
}) => {
  const zone = useOrgTimeZone();
  const [conflict] = preferenceConflicts(person.recommendationReasoning ?? []);
  const [onPlan] = person.selectedPlanAssignmentLabels ?? [];
  const [served] = summarizeCandidateSchedule(person.frequency, date, zone);
  const fact =
    onPlan === undefined ? served : `also on ${positionFromLabel(onPlan)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={person.fullName}
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        chosen === undefined ? null : styles.choice,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
    >
      <PersonContent
        person={person}
        caption={conflict ?? fact ?? ""}
        captionColor={
          conflict === undefined
            ? colors.inkSecondary
            : colors.statusPendingText
        }
      />
      {chosen === undefined ? null : (
        <View style={styles.check}>
          {chosen ? (
            <Glyph
              symbol="checkmark"
              size={14}
              color={colors.ink}
              weight="semibold"
            />
          ) : null}
        </View>
      )}
    </Pressable>
  );
};

/** Stands where a person's picture would. */
export const OpenSeatMark = () => (
  <View style={styles.open}>
    <View style={StyleSheet.absoluteFill}>
      <DashedCircle
        size={32}
        lineWidth={1}
        dash={3}
        gap={2.5}
        color={colors.inkTertiary}
      />
    </View>
    <Glyph symbol="addPerson" size={14} color={colors.inkSecondary} />
  </View>
);

const LeftOpen = ({ children }: { children: ReactNode }) => (
  <>
    <OpenSeatMark />
    {children}
  </>
);

/** A seat with who is suggested for it. It opens in place to show everyone else who could. */
const SeatRow = ({
  seat,
  person,
  note,
  choices,
  date,
  expanded,
  locked,
  onToggle,
  onChoose,
}: {
  seat: OpenRosterSeat;
  person: PersonWithAvailability | undefined;
  /** Something to know about them in this seat. */
  note: string | undefined;
  choices: readonly PersonWithAvailability[];
  date: Date;
  expanded: boolean;
  locked: boolean;
  onToggle: () => void;
  onChoose: (personId: string | null) => void;
}) => (
  <>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${seat.positionName}, ${person?.fullName ?? "left open"}`}
      accessibilityState={{
        expanded,
        disabled: locked || choices.length === 0,
      }}
      disabled={locked || choices.length === 0}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
    >
      {person === undefined ? (
        <LeftOpen>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText font="rowTitleEmphasized" numberOfLines={1}>
              {seat.positionName}
            </AppText>
            <AppText font="meta" color={colors.inkSecondary}>
              {choices.length === 0 ? "No one free" : "Left open"}
            </AppText>
          </View>
        </LeftOpen>
      ) : (
        <PersonContent
          person={person}
          caption={
            note === undefined
              ? seat.positionName
              : `${seat.positionName} · ${note}`
          }
        />
      )}
      {choices.length === 0 ? null : (
        <View style={{ opacity: locked ? 0 : 1 }}>
          <Glyph
            symbol={expanded ? "chevronDown" : "chevronRight"}
            size={13}
            color={colors.inkTertiary}
            weight="semibold"
          />
        </View>
      )}
    </Pressable>
    {expanded ? (
      <>
        {choices.map((choice) => (
          <ChoiceRow
            key={choice.id}
            person={choice}
            date={date}
            chosen={choice.id === person?.id}
            onPress={() => {
              onChoose(choice.id);
            }}
          />
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onChoose(null);
          }}
          style={({ pressed }) => [
            styles.row,
            styles.choice,
            pressed ? { backgroundColor: colors.surfaceHighlight } : null,
          ]}
        >
          <LeftOpen>
            <AppText font="rowTitle">Leave open</AppText>
          </LeftOpen>
        </Pressable>
      </>
    ) : null}
  </>
);

/** Who is suggested for each seat, and everyone else who could take it. */
export interface LineupReview {
  choices: ReadonlyMap<string, readonly PersonWithAvailability[]>;
  personFor: (seatKey: string) => PersonWithAvailability | undefined;
  noteFor: (week: LineupWeek, seatKey: string) => string | undefined;
  choose: (week: LineupWeek, seatKey: string, personId: string | null) => void;
}

/** A lineup to look over and change before anyone is added. */
export const LineupReviewSheet = ({
  title,
  view,
  renderControls,
  status,
  weeks,
  datesShown = false,
  review,
  onClose,
}: {
  title: string;
  /** Names what the controls chose. A seat opened in one view is closed in the next. */
  view: string;
  renderControls: (locked: boolean) => ReactNode;
  /** Shown in place of the seats while there are none. */
  status: ReactNode;
  /** Undefined until the suggestions load. */
  weeks: readonly LineupWeek[] | undefined;
  datesShown?: boolean;
  review: LineupReview;
  onClose: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const { addedCount, add } = useAddLineup(onClose);
  const [expanded, setExpanded] = useState<{
    view: string;
    seatKey: string;
  } | null>(null);
  const isAdding = addedCount !== null;
  const picks = (weeks ?? []).flatMap(({ ids, groups, seats }) =>
    seats.flatMap((seat): LineupPick[] => {
      const person = review.personFor(seat.key);
      return person === undefined ? [] : [{ ids, groups, seat, person }];
    })
  );
  const canAdd = !isAdding && picks.length > 0;
  let addTitle = weeks === undefined ? "Add" : `Add ${picks.length}`;
  if (isAdding) {
    addTitle = `Adding ${Math.min(addedCount + 1, picks.length)} of ${picks.length}`;
  }
  return (
    <EditorSheet
      title={title}
      onClose={onClose}
      actions={[
        {
          title: addTitle,
          // Plain glass keeps the title readable while the button is off.
          role: canAdd ? "prominent" : "secondary",
          disabled: !canAdd,
          onPress: () => {
            setExpanded(null);
            void add(picks);
          },
          testID: "fill-lineup-add",
        },
      ]}
    >
      {renderControls(isAdding)}
      {status}
      {weeks?.map((week) => (
        <View key={week.ids.planId} style={{ gap: Spacing.sm }}>
          {datesShown ? (
            <View style={styles.weekLabel}>
              <SectionHeader
                title={formatCalendarDateLabel(
                  week.date,
                  timeZone,
                  "weekdayMonthDay"
                )}
              />
            </View>
          ) : null}
          <SurfaceCard padding="none">
            {week.seats.map((seat, index) => {
              const isExpanded =
                expanded?.view === view && expanded.seatKey === seat.key;
              return (
                <Fragment key={seat.key}>
                  {index === 0 ? null : (
                    <Hairline inset={Spacing.lg + 32 + Spacing.md} />
                  )}
                  <SeatRow
                    seat={seat}
                    person={review.personFor(seat.key)}
                    note={review.noteFor(week, seat.key)}
                    choices={review.choices.get(seat.key) ?? []}
                    date={week.date}
                    expanded={isExpanded}
                    locked={isAdding}
                    onToggle={() => {
                      setExpanded(
                        isExpanded ? null : { view, seatKey: seat.key }
                      );
                    }}
                    onChoose={(personId) => {
                      review.choose(week, seat.key, personId);
                      setExpanded(null);
                    }}
                  />
                </Fragment>
              );
            })}
          </SurfaceCard>
        </View>
      ))}
    </EditorSheet>
  );
};

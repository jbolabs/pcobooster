import { Host, Picker, Text as SwiftText } from "@expo/ui/swift-ui";
import {
  controlSize,
  disabled,
  pickerStyle,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { summarizeCandidateSchedule } from "@pcobooster/planning-center-models/candidate-summary";
import type { SuggestedLineup } from "@pcobooster/planning-center-models/lineup-suggestions";
import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import { positionFromLabel } from "@pcobooster/planning-center-models/plan-assignment-labels";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import {
  alsoOn,
  choosePlanSeat,
} from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";
import {
  suggestWeeks,
  weeksChoices,
} from "@pcobooster/planning-center-models/weeks-lineup";
import type { PlanSeats } from "@pcobooster/planning-center-models/weeks-lineup";
import { useQueryClient } from "@tanstack/react-query";
import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { DashedCircle } from "../../components/dashed-circle";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { useToasts } from "../../lib/toasts";
import { useOfferUndo } from "../../lib/undo";
import { TirednessMeter } from "../assign/candidate-row";
import { tirednessPresentation } from "../assign/presentation";
import { EditorSheet } from "./editor-sheet";
import { HeldWrite } from "./held-write";
import { spotsNotReopened, untouchedAssignment } from "./lineup-undo";
import type { AddedPerson } from "./lineup-undo";
import {
  loadLineupWeeks,
  loadWeeksCandidates,
  WEEKS_FILLED,
} from "./lineup-weeks";
import type { LineupWeek } from "./lineup-weeks";
import { ReadStatus } from "./read-status";
import { planReads } from "./reads";
import type { PlanIds } from "./reads";
import { usePlanWriters } from "./use-plan-writer";
import { usualStaffingKey } from "./usual-staffing";
import type { UsualGroups } from "./usual-staffing";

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

type LineupScope = "plan" | "weeks";
const scopeLabels: Record<LineupScope, string> = {
  plan: "This plan",
  weeks: `Next ${WEEKS_FILLED} plans`,
};
const scopes: readonly LineupScope[] = ["plan", "weeks"];

const NO_PLANS: PlanSeats[] = [];

const useSuggestedLineup = (plan: LineupWeek, scope: LineupScope) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const timeZone = useOrgTimeZone();
  const query = useQuery({
    queryKey: [context.scope, "lineupCandidates", scope, plan.ids.planId],
    queryFn: async () => {
      const weeks =
        scope === "plan"
          ? [plan]
          : await loadLineupWeeks(
              context,
              cache,
              plan.ids,
              plan.date,
              // The button waits for it.
              cache.getQueryData<UsualPosition[] | null>(
                usualStaffingKey(context.scope, plan.ids.serviceTypeId)
              )
            );
      return {
        weeks,
        plans: await loadWeeksCandidates(context, cache, weeks),
      };
    },
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const plans = query.data?.plans ?? NO_PLANS;
  const suggested = useMemo(
    () => suggestWeeks(plans, timeZone),
    [plans, timeZone]
  );
  /** Changes made by hand. Each scope keeps its own. */
  const [edited, setEdited] = useState<
    Partial<Record<LineupScope, SuggestedLineup>>
  >({});
  const lineup = edited[scope] ?? suggested;
  const choices = useMemo(
    () => weeksChoices(plans, lineup, timeZone),
    [lineup, plans, timeZone]
  );
  return {
    query,
    choices,
    alsoOnFor: (week: LineupWeek, seatKey: string): string[] => {
      const person = choices
        .get(seatKey)
        ?.find(({ id }) => id === lineup.get(seatKey));
      return person === undefined
        ? []
        : alsoOn(person, seatKey, week.seats, lineup);
    },
    personFor: (seatKey: string): PersonWithAvailability | undefined => {
      const personId = lineup.get(seatKey);
      return choices.get(seatKey)?.find(({ id }) => id === personId);
    },
    /** Changes one seat; only seats on the same plan can be affected. */
    choose: (week: LineupWeek, seatKey: string, personId: string | null) => {
      const planKeys = new Set(week.seats.map(({ key }) => key));
      const planLineup = new Map(
        [...lineup].filter(([key]) => planKeys.has(key))
      );
      setEdited({
        ...edited,
        [scope]: new Map([
          ...lineup,
          ...choosePlanSeat(planLineup, choices, week.seats, seatKey, personId),
        ]),
      });
    },
  };
};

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
  return (
    <>
      <PersonAvatar
        name={person.fullName}
        photoUrl={person.photoThumbnailUrl}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText font="rowTitleEmphasized" numberOfLines={1}>
          {person.fullName}
        </AppText>
        <AppText font="meta" color={captionColor} numberOfLines={1}>
          {caption}
        </AppText>
      </View>
      {tiredness === undefined ? null : (
        <TirednessMeter tiredness={tiredness} />
      )}
    </>
  );
};

/** One person who could take the seat, with a preference it goes against or when they last served. */
const ChoiceRow = ({
  person,
  date,
  chosen,
  onPress,
}: {
  person: PersonWithAvailability;
  date: Date;
  chosen: boolean;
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
        styles.choice,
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
    </Pressable>
  );
};

const LeftOpen = ({ children }: { children: ReactNode }) => (
  <>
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
    {children}
  </>
);

/** A seat with who is suggested for it. It opens in place to show everyone else who could. */
const SeatRow = ({
  seat,
  person,
  otherPositions,
  choices,
  date,
  expanded,
  locked,
  onToggle,
  onChoose,
}: {
  seat: OpenRosterSeat;
  person: PersonWithAvailability | undefined;
  /** What else they would be on that day. */
  otherPositions: readonly string[];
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
          caption={[
            seat.positionName,
            ...(otherPositions.length === 0
              ? []
              : [`also on ${otherPositions.join(", ")}`]),
          ].join(" · ")}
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

interface LineupPick {
  ids: PlanIds;
  groups: readonly TeamPositionGroup[];
  seat: OpenRosterSeat;
  person: PersonWithAvailability;
  position: TeamPosition;
}

/** One at a time across plans: each write edits the same cached history. */
const inTurn = async <T,>(
  [item, ...rest]: readonly T[],
  run: (item: T) => Promise<void>
): Promise<void> => {
  if (item === undefined) {
    return;
  }
  await run(item);
  await inTurn(rest, run);
};

const ScopePicker = ({
  scope,
  locked,
  onChange,
}: {
  scope: LineupScope;
  locked: boolean;
  onChange: (scope: LineupScope) => void;
}) => (
  <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
    <Picker
      selection={scope}
      onSelectionChange={onChange}
      modifiers={[
        pickerStyle("segmented"),
        controlSize("large"),
        disabled(locked),
      ]}
    >
      {scopes.map((value) => (
        <SwiftText key={value} modifiers={[tag(value)]}>
          {scopeLabels[value]}
        </SwiftText>
      ))}
    </Picker>
  </Host>
);

/** Offers Undo for everyone a lineup added, and says which open spots didn't come back. */
const useOfferLineupUndo = () => {
  const context = useProductClient();
  const cache = useQueryClient();
  const writerFor = usePlanWriters();
  const toasts = useToasts();
  const offerUndo = useOfferUndo();
  return async (added: readonly AddedPerson[]) => {
    const held = new HeldWrite();
    offerUndo(
      `Added ${added.length} ${added.length === 1 ? "person" : "people"}`,
      held
    );
    if (await held.released) {
      return;
    }
    const removed: AddedPerson[] = [];
    await inTurn(added, async (person) => {
      const current = cache.getQueryData(
        planReads.groups(context, person.ids).queryKey
      );
      const assignment = untouchedAssignment(current ?? [], person.identity);
      // One Planning Center refuses stays on, and the writer says why.
      if (
        assignment !== undefined &&
        (await writerFor(person.ids).remove(assignment))
      ) {
        removed.push(person);
      }
    });
    try {
      const names = await spotsNotReopened(
        added,
        removed,
        async ({ serviceTypeId, planId }) =>
          await context.client.run((api) =>
            api.catalog.teamPositions({
              params: { serviceTypeId, planId },
              query: {},
            })
          )
      );
      if (names.length > 0) {
        toasts.showError(`Check open spots: ${names.join(", ")}`, {
          detail:
            "Planning Center shows fewer than before you added people. Add them again there if you still need them.",
        });
      }
    } catch {
      toasts.showError("Couldn’t check that the open spots came back.", {
        detail: "Look at the plan in Planning Center.",
      });
    }
  };
};

const FillLineupSheet = ({
  plan,
  onClose,
}: {
  plan: LineupWeek;
  onClose: () => void;
}) => {
  const [scope, setScope] = useState<LineupScope>("plan");
  const writerFor = usePlanWriters();
  const offerLineupUndo = useOfferLineupUndo();
  const timeZone = useOrgTimeZone();
  const { query, choices, alsoOnFor, personFor, choose } = useSuggestedLineup(
    plan,
    scope
  );
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  /** How many are on their plan so far, once adding starts. */
  const [addedCount, setAddedCount] = useState<number | null>(null);
  const isAdding = addedCount !== null;
  const weeks = query.data?.weeks ?? [];
  const picks = weeks.flatMap(({ ids, groups, seats }) =>
    seats.flatMap((seat): LineupPick[] => {
      const person = personFor(seat.key);
      const position = groups
        .find(({ teamId }) => teamId === seat.teamId)
        ?.positions.find(({ id }) => id === seat.positionId);
      return person === undefined || position === undefined
        ? []
        : [{ ids, groups, seat, person, position }];
    })
  );
  const canAdd = !isAdding && picks.length > 0;
  let addTitle = query.data === undefined ? "Add" : `Add ${picks.length}`;
  if (isAdding) {
    addTitle = `Adding ${Math.min(addedCount + 1, picks.length)} of ${picks.length}`;
  }
  const add = async () => {
    setExpandedKey(null);
    setAddedCount(0);
    const people: AddedPerson[] = [];
    // A refused one stays open on its plan, and the writer says why.
    await inTurn(picks, async ({ ids, groups, seat, person, position }) => {
      const result = await writerFor(ids).assign(
        person,
        position,
        seat.teamName,
        false
      );
      if (result === "scheduled") {
        people.push({
          ids,
          seat,
          before: groups,
          identity: {
            planId: ids.planId,
            teamId: position.teamId,
            positionId: position.id,
            personId: person.id,
          },
        });
      }
      setAddedCount((count) => (count ?? 0) + 1);
    });
    onClose();
    if (people.length > 0) {
      await offerLineupUndo(people);
    }
  };
  return (
    <EditorSheet
      title="Suggested lineup"
      onClose={onClose}
      actions={[
        {
          title: addTitle,
          // Plain glass keeps the title readable while the button is off.
          role: canAdd ? "prominent" : "secondary",
          disabled: !canAdd,
          onPress: () => {
            void add();
          },
          testID: "fill-lineup-add",
        },
      ]}
    >
      <ScopePicker
        scope={scope}
        locked={isAdding}
        onChange={(next) => {
          setScope(next);
          setExpandedKey(null);
        }}
      />
      {query.data === undefined ? (
        <ReadStatus
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      ) : null}
      {weeks.map((week) => (
        <View key={week.ids.planId} style={{ gap: Spacing.sm }}>
          {scope === "plan" ? null : (
            <View style={styles.weekLabel}>
              <SectionHeader
                title={formatCalendarDateLabel(
                  week.date,
                  timeZone,
                  "weekdayMonthDay"
                )}
              />
            </View>
          )}
          <SurfaceCard padding="none">
            {week.seats.map((seat, index) => (
              <Fragment key={seat.key}>
                {index === 0 ? null : (
                  <Hairline inset={Spacing.lg + 32 + Spacing.md} />
                )}
                <SeatRow
                  seat={seat}
                  person={personFor(seat.key)}
                  otherPositions={alsoOnFor(week, seat.key)}
                  choices={choices.get(seat.key) ?? []}
                  date={week.date}
                  expanded={expandedKey === seat.key}
                  locked={isAdding}
                  onToggle={() => {
                    setExpandedKey(expandedKey === seat.key ? null : seat.key);
                  }}
                  onChoose={(personId) => {
                    choose(week, seat.key, personId);
                    setExpandedKey(null);
                  }}
                />
              </Fragment>
            ))}
          </SurfaceCard>
        </View>
      ))}
    </EditorSheet>
  );
};

/** On an upcoming plan with open positions, suggests a lineup to review before anyone is added. */
export const FillLineupButton = ({
  ids,
  date,
  groups,
  usual,
}: {
  ids: PlanIds;
  date: Date | undefined;
  groups: readonly TeamPositionGroup[];
  /** The same positions, counting only the spots this church usually fills. */
  usual: UsualGroups;
}) => {
  const clock = useClock();
  /** The plan being filled, kept as it was when the sheet opened. */
  const [review, setReview] = useState<LineupWeek | null>(null);
  const seats = openRosterSeats(ids.planId, usual.groups ?? groups);
  if (date === undefined || date.getTime() <= clock.now().getTime()) {
    return null;
  }
  return (
    <>
      {seats.length === 0 ? null : (
        <PillButton
          title={`Fill ${seats.length} open ${seats.length === 1 ? "position" : "positions"}`}
          symbol="reasonFresh"
          kind="secondary"
          wide
          // Suggestions keep the seats they open with, so they wait for the final count.
          disabled={usual.isCounting}
          testID="fill-lineup"
          onPress={() => {
            setReview({ ids, date, groups, seats });
          }}
        />
      )}
      {review === null ? null : (
        <FillLineupSheet
          plan={review}
          onClose={() => {
            setReview(null);
          }}
        />
      )}
    </>
  );
};

import { Host, Picker, Text as SwiftText } from "@expo/ui/swift-ui";
import {
  controlSize,
  disabled,
  pickerStyle,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import type { SuggestedLineup } from "@pcobooster/planning-center-models/lineup-suggestions";
import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import {
  alsoOn,
  choosePlanSeat,
} from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";
import {
  suggestWeeks,
  weeksChoices,
} from "@pcobooster/planning-center-models/weeks-lineup";
import type { PlanSeats } from "@pcobooster/planning-center-models/weeks-lineup";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { PillButton } from "../../components/pill-button";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { LineupReviewSheet } from "./lineup-review";
import {
  alsoOnNote,
  loadLineupWeeks,
  loadWeeksCandidates,
  WEEKS_FILLED,
} from "./lineup-weeks";
import type { LineupWeek } from "./lineup-weeks";
import { ReadStatus } from "./read-status";
import type { PlanIds } from "./reads";
import { usualStaffingKey } from "./usual-staffing";
import type { UsualGroups } from "./usual-staffing";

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
  const personFor = (seatKey: string): PersonWithAvailability | undefined => {
    const personId = lineup.get(seatKey);
    return choices.get(seatKey)?.find(({ id }) => id === personId);
  };
  return {
    query,
    choices,
    personFor,
    /** What else they would be on that day. */
    noteFor: (week: LineupWeek, seatKey: string): string | undefined => {
      const person = personFor(seatKey);
      return person === undefined
        ? undefined
        : alsoOnNote(alsoOn(person, seatKey, week.seats, lineup));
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

const FillLineupSheet = ({
  plan,
  onClose,
}: {
  plan: LineupWeek;
  onClose: () => void;
}) => {
  const [scope, setScope] = useState<LineupScope>("plan");
  const { query, ...review } = useSuggestedLineup(plan, scope);
  return (
    <LineupReviewSheet
      title="Suggested lineup"
      view={scope}
      renderControls={(locked) => (
        <ScopePicker scope={scope} locked={locked} onChange={setScope} />
      )}
      status={
        query.data === undefined ? (
          <ReadStatus
            error={query.error}
            retry={() => {
              void query.refetch();
            }}
          />
        ) : null
      }
      weeks={query.data?.weeks}
      datesShown={scope === "weeks"}
      review={review}
      onClose={onClose}
    />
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

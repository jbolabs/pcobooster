import { Host, VStack } from "@expo/ui/swift-ui";
import { tint } from "@expo/ui/swift-ui/modifiers";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  chooseForSeat,
  keepEarlierTeam,
  secondSeatsOf,
  suggestablePeople,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  EarlierTeam,
  SuggestedLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import { suggestPlanSources } from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import { earlierTeamSeats } from "@pcobooster/planning-center-models/open-seats";
import { alsoOn } from "@pcobooster/planning-center-models/second-seats";
import type { PositionSeat } from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { MenuRow } from "../../components/menu-row";
import { PillButton } from "../../components/pill-button";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import {
  colors,
  resolvedTokenColor,
  useColorVariant,
} from "../../design/colors";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { planDayLabel } from "../new-plan/source";
import { useEarlierPlans } from "../new-plan/use-plan-sources";
import { LineupReviewSheet } from "./lineup-review";
import { alsoOnNote, loadWeeksCandidates } from "./lineup-weeks";
import type { LineupWeek } from "./lineup-weeks";
import { ReadStatus } from "./read-status";
import { planReads } from "./reads";
import type { PlanIds } from "./reads";

/** The plan to fill, as it was when the sheet opened. */
type PlanBefore = Omit<LineupWeek, "seats">;

const NO_TEAM: EarlierTeam = new Map();
const NO_SEATS: PositionSeat[] = [];

const EmptyNote = ({ children }: { children: string }) => (
  <AppText
    color={colors.inkSecondary}
    font="rowDetail"
    style={{ textAlign: "center" }}
  >
    {children}
  </AppText>
);

/** What an earlier plan's team leaves to bring to this one, and everyone who could take a seat. */
const useEarlierTeam = (plan: PlanBefore, source: DatedPlan | undefined) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const { planId, serviceTypeId } = plan.ids;
  const query = useQuery({
    queryKey: [
      context.scope,
      "lineupCandidates",
      "earlierTeam",
      planId,
      source?.plan.id,
    ],
    enabled: source !== undefined,
    queryFn: async () => {
      const earlier =
        source === undefined
          ? []
          : await cache.query(
              planReads.groups(context, {
                serviceTypeId,
                planId: source.plan.id,
                seriesId: source.plan.seriesId ?? undefined,
              })
            );
      const left = earlierTeamSeats(planId, earlier, plan.groups);
      const week: LineupWeek = { ...plan, seats: left.map(({ seat }) => seat) };
      const [loaded] =
        left.length === 0
          ? []
          : await loadWeeksCandidates(context, cache, [week]);
      return {
        week,
        hadPeople: earlierTeamSeats(planId, earlier, []).length > 0,
        seats: loaded?.seats ?? [],
        team: new Map(
          left.flatMap(({ seat, person }) =>
            person === null ? [] : [[seat.key, person] as const]
          )
        ),
      };
    },
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const team = query.data?.team ?? NO_TEAM;
  const seats = query.data?.seats ?? NO_SEATS;
  const { choices, suggested } = useMemo(() => {
    const free = suggestablePeople(seats, planId, secondSeatsOf(team));
    return { choices: free, suggested: keepEarlierTeam(free, team) };
  }, [planId, seats, team]);
  /** Changes made by hand, for each earlier plan. */
  const [edited, setEdited] = useState<Record<string, SuggestedLineup>>({});
  const sourceId = source?.plan.id ?? "";
  const lineup = edited[sourceId] ?? suggested;
  const personFor = (seatKey: string): PersonWithAvailability | undefined => {
    const personId = lineup.get(seatKey);
    return choices.get(seatKey)?.find(({ id }) => id === personId);
  };
  return {
    query,
    choices,
    personFor,
    /** Who they stand in for, or else their other positions that day. */
    noteFor: (week: LineupWeek, seatKey: string): string | undefined => {
      const person = personFor(seatKey);
      const earlier = team.get(seatKey);
      if (person === undefined) {
        return undefined;
      }
      return earlier === undefined || earlier.id === person.id
        ? alsoOnNote(alsoOn(person, seatKey, week.seats, lineup))
        : `instead of ${earlier.name}`;
    },
    choose: (_week: LineupWeek, seatKey: string, personId: string | null) => {
      setEdited({
        ...edited,
        [sourceId]: chooseForSeat(lineup, choices, seatKey, personId, team),
      });
    },
  };
};

const EarlierTeamSheet = ({
  plan,
  onClose,
}: {
  plan: PlanBefore;
  onClose: () => void;
}) => {
  const variant = useColorVariant();
  const day = formatCalendarDayInTimeZone(plan.date, useOrgTimeZone());
  const { history, pastPlans, reachingBack } = useEarlierPlans(
    plan.ids.serviceTypeId,
    day
  );
  const [chosenId, setChosenId] = useState<string | null>(null);
  const earlier = pastPlans.filter(
    (dated) => dated.plan.id !== plan.ids.planId
  );
  const suggestions = suggestPlanSources(earlier, day);
  const suggestedIds = new Set(suggestions.map((dated) => dated.plan.id));
  // The suggestion can still change while plans load, so nothing is chosen from it yet.
  const isFinding =
    history.data === undefined || (chosenId === null && reachingBack);
  const source = isFinding
    ? undefined
    : (earlier.find((dated) => dated.plan.id === chosenId) ?? suggestions[0]);
  const { query, ...review } = useEarlierTeam(plan, source);

  const loadingOrFailed = isFinding ? history : query;
  let status = (
    <ReadStatus
      error={loadingOrFailed.error}
      retry={() => {
        void loadingOrFailed.refetch();
      }}
    />
  );
  if (!isFinding && source === undefined) {
    status = <EmptyNote>No earlier plans</EmptyNote>;
  } else if (query.data?.hadPeople === false) {
    status = <EmptyNote>No one was scheduled</EmptyNote>;
  } else if (query.data !== undefined) {
    status = <EmptyNote>Everyone’s on this plan</EmptyNote>;
  }
  const hasSeats = query.data !== undefined && query.data.seats.length > 0;
  return (
    <LineupReviewSheet
      title="Earlier team"
      view={source?.plan.id ?? ""}
      renderControls={(locked) =>
        source === undefined ? null : (
          <SurfaceCard>
            <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
              <VStack modifiers={[tint(resolvedTokenColor("ink", variant))]}>
                {" "}
                <MenuRow
                  label="From"
                  isDisabled={locked}
                  onSelect={setChosenId}
                  options={[
                    ...suggestions.map((dated) => ({
                      value: dated.plan.id,
                      title: `${dated.reason}, ${planDayLabel(dated.day)}`,
                    })),
                    ...earlier.flatMap((dated) =>
                      suggestedIds.has(dated.plan.id)
                        ? []
                        : [
                            {
                              value: dated.plan.id,
                              title: planDayLabel(dated.day),
                            },
                          ]
                    ),
                  ]}
                  selection={source.plan.id}
                  testID="earlier-team-source"
                />
              </VStack>{" "}
            </Host>
          </SurfaceCard>
        )
      }
      status={hasSeats ? null : status}
      weeks={hasSeats ? [query.data.week] : undefined}
      review={review}
      onClose={onClose}
    />
  );
};

/** On an upcoming plan, brings an earlier plan's team to it, to review before anyone is added. */
export const EarlierTeamButton = ({
  ids,
  date,
  groups,
  wide = true,
}: {
  ids: PlanIds;
  date: Date | undefined;
  groups: readonly TeamPositionGroup[];
  wide?: boolean;
}) => {
  const clock = useClock();
  const [plan, setPlan] = useState<PlanBefore | null>(null);
  if (date === undefined || date.getTime() <= clock.now().getTime()) {
    return null;
  }
  return (
    <>
      <PillButton
        title="Use an earlier team"
        symbol="reasonHistory"
        kind="secondary"
        wide={wide}
        testID="earlier-team"
        onPress={() => {
          setPlan({ ids, date, groups });
        }}
      />
      {plan === null ? null : (
        <EarlierTeamSheet
          plan={plan}
          onClose={() => {
            setPlan(null);
          }}
        />
      )}
    </>
  );
};

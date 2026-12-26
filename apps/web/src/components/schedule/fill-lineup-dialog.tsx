import {
  chooseForSeat,
  keepEarlierTeam,
  secondSeatsOf,
  suggestablePeople,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  EarlierPerson,
  EarlierTeam,
  SuggestedLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import {
  alsoOn,
  choosePlanSeat,
  seatChoices,
  suggestPlanLineup,
} from "@pcobooster/planning-center-models/second-seats";
import type { PositionSeat } from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Sparkles } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import {
  PersonAvatar,
  PersonFact,
  PreferenceConflict,
  SeatChoices,
} from "@/components/schedule/seat-choices";
import { TirednessScore } from "@/components/schedule/tiredness-score";
import { Button } from "@/components/ui/button";
import { Item } from "@/components/ui/item";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useFillLineup } from "@/hooks/use-fill-lineup";
import type { LineupPick } from "@/hooks/use-fill-lineup";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { loadScoredCandidates } from "@/hooks/use-position-candidates";
import { useIsCountingOpen } from "@/hooks/use-usual-staffing";
import { queryKeys } from "@/lib/query-keys";
import { ReplayMask } from "@/lib/replay-mask";
import { isUpcoming } from "@/lib/schedule/upcoming";
import { cn } from "@/lib/utils";

export interface PlanRef {
  serviceTypeId: string;
  planId: string;
  dateKey: string;
}

const NO_LINEUP: SuggestedLineup = new Map();
const NO_CHOICES: ReadonlyMap<string, PersonWithAvailability[]> = new Map();

/** A preference it goes against, who they stand in for, or the other positions they have, or else their own fact. */
const SeatFact = ({
  person,
  earlierPerson,
  otherPositions,
  dateKey,
}: {
  person: PersonWithAvailability;
  earlierPerson: EarlierPerson | undefined;
  otherPositions: readonly string[];
  dateKey: string;
}) => {
  const [conflict] = preferenceConflicts(person.recommendationReasoning ?? []);
  if (conflict !== undefined) {
    return <PreferenceConflict>{conflict}</PreferenceConflict>;
  }
  if (earlierPerson !== undefined && earlierPerson.id !== person.id) {
    return (
      <>
        instead of <ReplayMask>{earlierPerson.name}</ReplayMask>
      </>
    );
  }
  return otherPositions.length > 0 ? (
    `also on ${otherPositions.join(", ")}`
  ) : (
    <PersonFact person={person} dateKey={dateKey} />
  );
};

const seatCaption = (hasChoices: boolean): string =>
  hasChoices ? "Left open" : "No one free";

type SeatState = "idle" | "adding" | "added";

const SeatRowContent = ({
  seat,
  person,
  earlierPerson,
  otherPositions,
  hasChoices,
  dateKey,
  state,
  failure,
  labelId,
}: {
  /** Names the button around the row. */
  labelId?: string;
  seat: OpenRosterSeat;
  person: PersonWithAvailability | null;
  earlierPerson: EarlierPerson | undefined;
  /** Their other positions on this plan. */
  otherPositions: readonly string[];
  hasChoices: boolean;
  dateKey: string;
  state: SeatState;
  failure: string | null;
}) => (
  <span id={labelId} className="flex min-w-0 flex-1 items-center gap-3">
    {person === null ? (
      <span
        aria-hidden
        className="border-muted-foreground/40 size-8 shrink-0 rounded-full border border-dashed"
      />
    ) : (
      <PersonAvatar person={person} />
    )}
    <span className="flex min-w-0 flex-1 flex-col">
      {person === null ? (
        <span className="truncate text-sm font-medium">
          {seat.positionName}
        </span>
      ) : (
        <span className="text-sm font-medium max-[19rem]:text-wrap min-[19rem]:truncate">
          <ReplayMask>{person.fullName}</ReplayMask>
        </span>
      )}
      <span
        className={cn(
          "text-muted-foreground text-xs",
          failure === null && "truncate"
        )}
      >
        {person === null ? seatCaption(hasChoices) : seat.positionName}
        {person === null ? null : " · "}
        {failure === null ? null : (
          <span className="text-destructive">{failure}</span>
        )}
        {failure === null && person !== null ? (
          <SeatFact
            person={person}
            earlierPerson={earlierPerson}
            otherPositions={otherPositions}
            dateKey={dateKey}
          />
        ) : null}
      </span>
    </span>
    {person?.tiredness === undefined ? null : (
      <TirednessScore tiredness={person.tiredness} />
    )}
    <span className="text-muted-foreground flex size-4 shrink-0 items-center justify-center">
      {state === "adding" ? <Spinner className="size-4" /> : null}
      {state === "added" ? (
        <Check className="text-status-confirmed size-4" aria-label="Added" />
      ) : null}
      {state === "idle" && hasChoices ? (
        <ChevronsUpDown className="size-3.5" aria-hidden />
      ) : null}
    </span>
  </span>
);

const SeatRow = ({
  locked,
  choices,
  onChoose,
  ...content
}: {
  seat: OpenRosterSeat;
  person: PersonWithAvailability | null;
  earlierPerson: EarlierPerson | undefined;
  otherPositions: readonly string[];
  choices: readonly PersonWithAvailability[];
  dateKey: string;
  state: SeatState;
  failure: string | null;
  /** People are being added, so nothing can change. */
  locked: boolean;
  onChoose: (personId: string | null) => void;
}) => {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const hasChoices = choices.length > 0;
  const { seat, person, dateKey, state } = content;
  if (locked || state === "added" || !hasChoices) {
    return (
      <Item size="row">
        <SeatRowContent {...content} hasChoices={hasChoices} />
      </Item>
    );
  }
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Item
            size="row"
            render={<button type="button" aria-labelledby={labelId} />}
          />
        }
      >
        <SeatRowContent {...content} labelId={labelId} hasChoices />
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={seat.positionName}
        showTitle
        align="end"
        className="w-80"
      >
        <SeatChoices
          chosenId={person?.id ?? null}
          choices={choices}
          dateKey={dateKey}
          onChoose={(personId) => {
            onChoose(personId);
            setOpen(false);
          }}
          onLeaveOpen={() => {
            onChoose(null);
            setOpen(false);
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

const SeatRowSkeleton = ({ seat }: { seat: OpenRosterSeat }) => (
  <div className="flex min-h-12 items-center gap-3 px-1.5">
    <Skeleton variant="round" className="size-8 shrink-0" />
    <span className="flex flex-1 flex-col gap-1.5">
      <Skeleton variant="text" className="h-3.5 w-32" />
      <span className="text-muted-foreground text-xs leading-none">
        {seat.positionName}
      </span>
    </span>
    <Skeleton variant="text" className="h-4 w-14" />
  </div>
);

/** Rows while the number of open spots is still being worked out. */
const CountingSkeleton = () => (
  <div className="flex flex-col max-md:px-2.5 md:-mx-1.5" aria-busy>
    {["first", "second", "third", "fourth"].map((row) => (
      <div key={row} className="flex min-h-12 items-center gap-3 px-1.5">
        <Skeleton variant="round" className="size-8 shrink-0" />
        <span className="flex flex-1 flex-col gap-1.5">
          <Skeleton variant="text" className="h-3.5 w-32" />
          <Skeleton variant="text" className="h-3 w-20" />
        </span>
      </div>
    ))}
  </div>
);

const groupSeatsByTeam = (
  seats: readonly OpenRosterSeat[]
): { teamId: string; teamName: string; seats: OpenRosterSeat[] }[] => {
  const teams = new Map<
    string,
    { teamId: string; teamName: string; seats: OpenRosterSeat[] }
  >();
  for (const seat of seats) {
    const { teamId, teamName } = seat;
    const team = teams.get(teamId) ?? { teamId, teamName, seats: [] };
    team.seats.push(seat);
    teams.set(teamId, team);
  }
  return [...teams.values()];
};

const useLineupReview = (
  seats: readonly OpenRosterSeat[],
  plan: PlanRef,
  earlierTeam: EarlierTeam | undefined
) => {
  const queryClient = useQueryClient();
  const { serviceTypeId, planId, dateKey } = plan;
  const query = useQuery({
    queryKey: queryKeys.lineupCandidates(seats.map(({ key }) => key)),
    queryFn: async () =>
      await loadScoredCandidates(
        queryClient,
        seats.map(({ teamId, positionId, timePreferenceOptionId }) => ({
          serviceTypeId,
          teamId,
          positionId,
          planId,
          dateKey,
          timePreferenceOptionId,
        }))
      ),
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const { data } = query;
  const { choices, suggested } = useMemo(() => {
    if (data === undefined) {
      return { choices: NO_CHOICES, suggested: NO_LINEUP };
    }
    const filled = seats.map((seat, index): PositionSeat => ({
      ...seat,
      people: data[index] ?? [],
    }));
    if (earlierTeam === undefined) {
      return {
        choices: seatChoices(filled, planId),
        suggested: suggestPlanLineup(filled, planId),
      };
    }
    const free = suggestablePeople(filled, planId, secondSeatsOf(earlierTeam));
    return { choices: free, suggested: keepEarlierTeam(free, earlierTeam) };
  }, [data, earlierTeam, planId, seats]);
  const [edited, setEdited] = useState<SuggestedLineup | null>(null);
  const lineup = edited ?? suggested;
  const picks = new Map<string, LineupPick>();
  for (const seat of seats) {
    const personId = lineup.get(seat.key);
    const person = choices.get(seat.key)?.find(({ id }) => id === personId);
    if (person !== undefined) {
      picks.set(seat.key, { seat, person });
    }
  }
  const choose = (seatKey: string, personId: string | null) => {
    setEdited(
      earlierTeam === undefined
        ? choosePlanSeat(lineup, choices, seats, seatKey, personId)
        : chooseForSeat(lineup, choices, seatKey, personId, earlierTeam)
    );
  };
  return { query, choices, lineup, picks, choose };
};

export const LineupReview = ({
  seats,
  plan,
  earlierTeam,
  onClose,
}: {
  seats: readonly OpenRosterSeat[];
  plan: PlanRef;
  /** Keeps these people where they are free, and suggests someone else where they aren't. */
  earlierTeam?: EarlierTeam;
  onClose: () => void;
}) => {
  const { query, choices, lineup, picks, choose } = useLineupReview(
    seats,
    plan,
    earlierTeam
  );
  const { adding, added, failures, fill } = useFillLineup({
    serviceTypeId: plan.serviceTypeId,
    onFilled: onClose,
  });
  const isAdding = adding !== null;
  const remaining = [...picks.values()].filter(
    ({ seat }) => !added.has(seat.key)
  );
  const takenIds = new Set<string>();
  for (const [key, { person }] of picks) {
    if (added.has(key)) {
      takenIds.add(person.id);
    }
  }
  const seatState = (key: string): SeatState => {
    if (adding === key) {
      return "adding";
    }
    return added.has(key) ? "added" : "idle";
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-md:px-2.5 md:-mx-1.5 md:max-h-[60dvh]">
        <QueryDataBoundary query={query} title="Couldn’t suggest a lineup">
          <div className="flex flex-col gap-4">
            {groupSeatsByTeam(seats).map((team) => (
              <section key={team.teamId} aria-label={team.teamName}>
                <h3 className="px-1.5 pb-1 text-sm font-semibold">
                  {team.teamName}
                </h3>
                {team.seats.map((seat) => {
                  if (query.data === undefined) {
                    return <SeatRowSkeleton key={seat.key} seat={seat} />;
                  }
                  const person = picks.get(seat.key)?.person ?? null;
                  const failure = failures.get(seat.key);
                  return (
                    <SeatRow
                      key={seat.key}
                      seat={seat}
                      person={person}
                      choices={(choices.get(seat.key) ?? []).filter(
                        ({ id }) =>
                          !takenIds.has(id) ||
                          lineup.get(seat.key) === id ||
                          earlierTeam?.get(seat.key)?.id === id
                      )}
                      earlierPerson={earlierTeam?.get(seat.key)}
                      otherPositions={
                        person === null
                          ? []
                          : alsoOn(person, seat.key, seats, lineup)
                      }
                      dateKey={plan.dateKey}
                      state={seatState(seat.key)}
                      failure={
                        failure !== undefined && failure.personId === person?.id
                          ? failure.message
                          : null
                      }
                      locked={isAdding}
                      onChoose={(personId) => {
                        choose(seat.key, personId);
                      }}
                    />
                  );
                })}
              </section>
            ))}
          </div>
        </QueryDataBoundary>
      </div>
      <ResponsiveDialogFooter>
        <Button
          type="button"
          disabled={isAdding || remaining.length === 0}
          onClick={() => {
            void fill(remaining);
          }}
        >
          {isAdding ? <Spinner /> : null}
          {isAdding ? "Adding" : `Add ${remaining.length || ""}`.trim()}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
};

/** Suggests someone for every open position on a plan, to review before anyone is added. */
export const FillLineupButton = ({
  groups,
  serviceTypeId,
  planId,
  dateKey,
}: {
  groups: readonly TeamPositionGroup[] | undefined;
  serviceTypeId: string;
  planId: string;
  dateKey: string | null;
}) => {
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const isCounting = useIsCountingOpen(serviceTypeId);
  const openSeats = useMemo(
    () => openRosterSeats(planId, groups ?? []),
    [groups, planId]
  );
  const [open, setOpen] = useState(false);
  /**
   * The seats as they were on opening, so rows stay put while people are added; null until the
   * open spots are counted.
   */
  const [seats, setSeats] = useState<readonly OpenRosterSeat[] | null>(null);
  if (open && seats === null && !isCounting) {
    setSeats(openSeats);
  }
  const canSuggest =
    dateKey !== null &&
    isUpcoming(dateKey) &&
    openSeats.length > 0 &&
    // Someone who schedules only the teams they lead can't fill a whole plan.
    abilities?.scheduleAllTeams !== false;

  return (
    <>
      {canSuggest ? (
        <Button
          type="button"
          variant="secondary"
          className="flex-1 md:flex-none"
          onClick={() => {
            setSeats(null);
            setOpen(true);
          }}
        >
          <Sparkles aria-hidden />
          {isCounting ? "Fill open" : `Fill ${openSeats.length} open`}
        </Button>
      ) : null}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-lg">
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Suggested lineup</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          {seats === null ? <CountingSkeleton /> : null}
          {seats?.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center text-sm">
              Nothing left to fill
            </p>
          ) : null}
          {dateKey === null || seats === null || seats.length === 0 ? null : (
            <LineupReview
              seats={seats}
              plan={{ serviceTypeId, planId, dateKey }}
              onClose={() => {
                setOpen(false);
              }}
            />
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
};

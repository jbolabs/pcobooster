import { summarizeCandidateSchedule } from "@pcobooster/planning-center-models/candidate-summary";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import {
  chooseForSeat,
  keepEarlierTeam,
  suggestablePeople,
  suggestLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  EarlierPerson,
  SuggestedLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import type {
  PersonWithAvailability,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Sparkles, UserX } from "lucide-react";
import { useMemo, useState } from "react";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import { TirednessScore } from "@/components/schedule/tiredness-score";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { loadScoredCandidates } from "@/hooks/use-position-candidates";
import { queryKeys } from "@/lib/query-keys";
import { ReplayMask } from "@/lib/replay-mask";
import { openRosterSeats } from "@/lib/schedule/open-positions";
import type { OpenRosterSeat } from "@/lib/schedule/open-positions";
import { isUpcoming } from "@/lib/schedule/upcoming";
import { cn } from "@/lib/utils";

/** Who had each seat on an earlier plan, by seat key. */
export type EarlierTeam = ReadonlyMap<string, EarlierPerson>;

export interface PlanRef {
  serviceTypeId: string;
  planId: string;
  dateKey: string;
}

const NO_CHOICES: ReadonlyMap<string, PersonWithAvailability[]> = new Map();

const PersonAvatar = ({ person }: { person: PersonWithAvailability }) => (
  <Avatar className="shrink-0">
    <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
    <AvatarFallback>{getInitials(person.fullName)}</AvatarFallback>
  </Avatar>
);

/** The one thing worth knowing first: a preference this goes against, or when they last served. */
const PersonFact = ({
  person,
  dateKey,
}: {
  person: PersonWithAvailability;
  dateKey: string;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const [conflict] = preferenceConflicts(person.recommendationReasoning ?? []);
  if (conflict !== undefined) {
    return <span className="text-status-scheduled">{conflict}</span>;
  }
  const [fact] = summarizeCandidateSchedule(
    person.frequency,
    new Date(dateKey),
    orgTimeZone
  );
  return fact ?? null;
};

/** Who they stand in for when the seat was someone else's, or else their own fact. */
const SeatFact = ({
  person,
  earlierPerson,
  dateKey,
}: {
  person: PersonWithAvailability;
  earlierPerson: EarlierPerson | undefined;
  dateKey: string;
}) =>
  earlierPerson === undefined || earlierPerson.id === person.id ? (
    <PersonFact person={person} dateKey={dateKey} />
  ) : (
    <>
      instead of <ReplayMask>{earlierPerson.name}</ReplayMask>
    </>
  );

const SeatChoices = ({
  choices,
  chosenId,
  dateKey,
  onChoose,
}: {
  chosenId: string | null;
  choices: readonly PersonWithAvailability[];
  dateKey: string;
  onChoose: (personId: string | null) => void;
}) => (
  <Command>
    <CommandInput placeholder="Search people" />
    <CommandList>
      <CommandEmpty>No one free</CommandEmpty>
      <CommandGroup>
        {choices.map((person) => (
          <CommandItem
            key={person.id}
            value={`${person.fullName} ${person.id}`}
            data-checked={person.id === chosenId}
            onSelect={() => {
              onChoose(person.id);
            }}
          >
            <PersonAvatar person={person} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">
                <ReplayMask>{person.fullName}</ReplayMask>
              </span>
              <span className="text-muted-foreground truncate text-xs font-normal">
                <PersonFact person={person} dateKey={dateKey} />
              </span>
            </span>
            {person.tiredness === undefined ? null : (
              <TirednessScore tiredness={person.tiredness} />
            )}
          </CommandItem>
        ))}
        <CommandItem
          value="Leave open"
          onSelect={() => {
            onChoose(null);
          }}
        >
          <span className="flex size-8 shrink-0 items-center justify-center">
            <UserX aria-hidden />
          </span>
          Leave open
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </Command>
);

const seatCaption = (hasChoices: boolean): string =>
  hasChoices ? "Left open" : "No one free";

type SeatState = "idle" | "adding" | "added";

const SeatRowContent = ({
  seat,
  person,
  earlierPerson,
  hasChoices,
  dateKey,
  state,
  failure,
}: {
  seat: OpenRosterSeat;
  person: PersonWithAvailability | null;
  earlierPerson: EarlierPerson | undefined;
  hasChoices: boolean;
  dateKey: string;
  state: SeatState;
  failure: string | null;
}) => (
  <span className="flex min-w-0 flex-1 items-center gap-3">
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
        <span className="truncate text-sm font-medium">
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
  choices: readonly PersonWithAvailability[];
  dateKey: string;
  state: SeatState;
  failure: string | null;
  /** People are being added, so nothing can change. */
  locked: boolean;
  onChoose: (personId: string | null) => void;
}) => {
  const [open, setOpen] = useState(false);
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
            render={
              <button
                type="button"
                aria-label={`${seat.positionName}, ${person === null ? "left open" : "change person"}`}
              />
            }
          />
        }
      >
        <SeatRowContent {...content} hasChoices />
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
    queryKey: queryKeys.lineupCandidates(
      planId,
      seats.map(({ key }) => key)
    ),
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
  const choices = useMemo(
    () =>
      data === undefined
        ? NO_CHOICES
        : suggestablePeople(
            seats.map(({ key }, index) => ({ key, people: data[index] ?? [] })),
            planId
          ),
    [data, planId, seats]
  );
  const suggested = useMemo(
    () =>
      earlierTeam === undefined
        ? suggestLineup(choices)
        : keepEarlierTeam(choices, earlierTeam),
    [choices, earlierTeam]
  );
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
    setEdited(chooseForSeat(lineup, choices, seatKey, personId));
  };
  return { query, choices, picks, choose };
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
  const { query, choices, picks, choose } = useLineupReview(
    seats,
    plan,
    earlierTeam
  );
  const { adding, added, failures, fill } = useFillLineup({
    serviceTypeId: plan.serviceTypeId,
    planId: plan.planId,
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
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pt-3 md:-mx-1.5 md:max-h-[60dvh] md:px-0 md:pt-0">
        <QueryDataBoundary query={query} title="Couldn't suggest a lineup">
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
                        ({ id }) => !takenIds.has(id)
                      )}
                      earlierPerson={earlierTeam?.get(seat.key)}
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
  const openSeats = useMemo(() => openRosterSeats(groups ?? []), [groups]);
  const [open, setOpen] = useState(false);
  /** The seats as they were on opening, so rows stay put while people are added. */
  const [seats, setSeats] = useState<readonly OpenRosterSeat[]>([]);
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
          className="w-full md:w-fit"
          onClick={() => {
            setSeats(openSeats);
            setOpen(true);
          }}
        >
          <Sparkles aria-hidden />
          Fill {openSeats.length} open{" "}
          {openSeats.length === 1 ? "position" : "positions"}
        </Button>
      ) : null}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-lg">
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Suggested lineup</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          {dateKey === null ? null : (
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

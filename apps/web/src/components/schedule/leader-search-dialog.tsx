import {
  formatCalendarDateLabel,
  orgCalendarDaysBetween,
} from "@pcobooster/planning-center-models/calendar";
import {
  keysStartTicked,
  positionForAnyService,
} from "@pcobooster/planning-center-models/plan-leaders";
import type { LedSong } from "@pcobooster/planning-center-models/plan-leaders";
import {
  formatTimeOfDay,
  keyLabelOf,
} from "@pcobooster/planning-center-models/plan-overview";
import { seatChoices } from "@pcobooster/planning-center-models/second-seats";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import {
  PersonAvatar,
  PersonFact,
  SeatChoicesSkeleton,
} from "@/components/schedule/seat-choices";
import type { PickerSeat } from "@/components/schedule/seat-picker";
import { TirednessScore } from "@/components/schedule/tiredness-score";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Item } from "@/components/ui/item";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useLeadSongs } from "@/hooks/use-lead-songs";
import type { LeaderChoice } from "@/hooks/use-lead-songs";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanItems } from "@/hooks/use-plan-items";
import { usePlanTimes } from "@/hooks/use-plan-times";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { loadScoredCandidates } from "@/hooks/use-position-candidates";
import { useScheduleLeader } from "@/hooks/use-schedule-leader";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
import { ReplayMask } from "@/lib/replay-mask";
import { PERSON_STEP } from "@/lib/schedule/schedule-leader";
import type { LeaderKeyChange } from "@/lib/schedule/schedule-leader";

const NOBODY: readonly PersonWithAvailability[] = [];

type StepState = "idle" | "saving" | "saved";

const StepMark = ({ state }: { state: Exclude<StepState, "idle"> }) =>
  state === "saving" ? (
    <Spinner className="size-4 shrink-0" />
  ) : (
    <Check
      className="text-status-confirmed size-4 shrink-0"
      aria-label="Saved"
    />
  );

/** "A to G", or the key it stays in. */
const songKeyLabel = ({ item, change }: LedSong, changes: boolean): string => {
  if (change === null || !changes) {
    return keyLabelOf(item.key) ?? "No key";
  }
  return change.from === null ? change.to : `${change.from} to ${change.to}`;
};

const songNote = (
  { led, change, missingKey }: LedSong,
  changes: boolean
): string | null => {
  if (missingKey !== null) {
    return `Last led in ${missingKey}, not one of its keys`;
  }
  if (change !== null && !changes) {
    return `Theirs is ${change.to}`;
  }
  return led ? null : "Not led";
};

const SongRow = ({
  song,
  canChange,
  ticked,
  onTick,
  state,
  failure,
  locked,
}: {
  song: LedSong;
  /** Whether the reader may change the plan's keys. */
  canChange: boolean;
  ticked: boolean;
  onTick: () => void;
  state: StepState;
  failure: string | null;
  locked: boolean;
}) => {
  const id = useId();
  const changes = canChange && song.change !== null;
  const note = songNote(song, changes);
  return (
    <div className="flex min-h-9 items-center gap-5 py-1 text-sm pointer-coarse:min-h-11">
      <span className="flex size-4 shrink-0 items-center justify-center">
        {state === "idle" && changes ? (
          <Checkbox
            id={id}
            checked={ticked}
            disabled={locked}
            onCheckedChange={onTick}
          />
        ) : null}
        {state === "idle" ? null : <StepMark state={state} />}
      </span>
      <label htmlFor={id} className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate">{song.item.title}</span>
          <span
            className={
              changes
                ? "shrink-0 font-medium"
                : "text-muted-foreground shrink-0"
            }
          >
            {songKeyLabel(song, changes)}
          </span>
        </span>
        {failure === null && note !== null ? (
          <span className="text-muted-foreground text-xs">{note}</span>
        ) : null}
        {failure === null ? null : (
          <span className="text-destructive text-xs">{failure}</span>
        )}
      </label>
    </div>
  );
};

const keyChangesLabel = (songs: readonly LedSong[]): string | null => {
  const count = songs.filter(({ change }) => change !== null).length;
  if (count === 0) {
    return null;
  }
  return count === 1 ? "1 key change" : `${count} key changes`;
};

const PersonRow = ({
  choice: { person, led, songs },
  songCount,
  dateKey,
  chosen,
  state,
  locked,
  onChoose,
}: {
  choice: LeaderChoice;
  /** Null until what they led is known. */
  songCount: number | null;
  dateKey: string;
  chosen: boolean;
  state: StepState;
  locked: boolean;
  onChoose: () => void;
}) => {
  const labelId = useId();
  return (
    <Item
      size="row"
      variant={chosen ? "selected" : "default"}
      render={
        <button
          type="button"
          aria-labelledby={labelId}
          aria-pressed={chosen}
          disabled={locked && !chosen}
          onClick={locked ? undefined : onChoose}
        />
      }
    >
      <span id={labelId} className="flex min-w-0 flex-1 items-center gap-3">
        <PersonAvatar person={person} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">
            <ReplayMask>{person.fullName}</ReplayMask>
          </span>
          <span className="text-muted-foreground truncate text-xs font-normal">
            {songCount === null ? (
              <PersonFact person={person} dateKey={dateKey} />
            ) : (
              [`Led ${led} of ${songCount}`, keyChangesLabel(songs)]
                .filter((part) => part !== null)
                .join(" · ")
            )}
          </span>
        </span>
        {person.tiredness === undefined ? null : (
          <TirednessScore tiredness={person.tiredness} />
        )}
        {state === "idle" ? null : <StepMark state={state} />}
      </span>
    </Item>
  );
};

/** Who is free for the seat, best first, and who is away. */
const useSeatPeople = ({
  serviceTypeId,
  planId,
  dateKey,
  position,
}: PickerSeat) => {
  const queryClient = useQueryClient();
  const key = `${planId}:${position.teamId}:${position.id}`;
  const query = useQuery({
    queryKey: queryKeys.lineupCandidates([key]),
    queryFn: async () =>
      await loadScoredCandidates(queryClient, [
        {
          serviceTypeId,
          teamId: position.teamId,
          positionId: position.id,
          planId,
          dateKey,
          timePreferenceOptionId: position.timePreferenceOptionId ?? null,
        },
      ]),
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const { data } = query;
  return useMemo(() => {
    const candidates = data?.[0];
    const free = seatChoices(
      [
        {
          key,
          teamId: position.teamId,
          teamName: position.teamName ?? "",
          positionName: position.name,
          people: candidates ?? NOBODY,
        },
      ],
      planId
    ).get(key);
    return {
      query,
      candidates: candidates ?? NOBODY,
      free: candidates === undefined ? undefined : free,
      away: (candidates ?? NOBODY).filter(
        ({ isBlockedForDate }) => isBlockedForDate === true
      ),
    };
  }, [data, key, planId, position, query]);
};

/** How many services one order holds, and which one each item is for. */
const useServiceLabels = ({ serviceTypeId, planId }: PickerSeat) => {
  const timeZone = useOrganizationTimeZone();
  const { data: items } = usePlanItems(serviceTypeId, planId);
  const { data: times } = usePlanTimes(serviceTypeId, planId);
  return useMemo(() => {
    const parts = servicePartsOf(items ?? [], times ?? []) ?? [];
    return {
      serviceCount: Math.max(parts.length, 1),
      labelOf: new Map(
        parts.flatMap(({ time, items: own }) =>
          own.map(
            ({ id }) => [id, formatTimeOfDay(time.startsAt, timeZone)] as const
          )
        )
      ),
    };
  }, [items, times, timeZone]);
};

const saveLabel = (keyCount: number, isScheduled: boolean): string => {
  const keys = `${keyCount} ${keyCount === 1 ? "key" : "keys"}`;
  if (isScheduled) {
    return `Try ${keys} again`;
  }
  return keyCount === 0 ? "Schedule" : `Schedule and change ${keys}`;
};

const stepState = (
  step: string,
  running: string | null,
  isSaved: boolean
): StepState => {
  if (running === step) {
    return "saving";
  }
  return isSaved ? "saved" : "idle";
};

/** Who is chosen, which of their keys are ticked, and how saving them goes. */
const useLeaderForm = (
  { serviceTypeId, planId, dateKey, position }: PickerSeat,
  choices: readonly LeaderChoice[],
  serviceCount: number,
  onSaved: () => void
) => {
  const timeZone = useOrganizationTimeZone();
  const canChangeKeys = usePlanControls(serviceTypeId).editPlan;
  const { saved, failures, running, save } = useScheduleLeader(onSaved);
  const [chosenId, setChosenId] = useState<string | null>(null);
  /** Songs whose tick was turned from how it started. */
  const [turned, setTurned] = useState<ReadonlySet<string>>(() => new Set());
  /** Everyone as they were when saving began: a saved key no longer looks like a change. */
  const [submitted, setSubmitted] = useState<readonly LeaderChoice[] | null>(
    null
  );

  const startTicked = keysStartTicked({
    daysAhead: orgCalendarDaysBetween(
      currentDate(),
      new Date(dateKey),
      timeZone
    ),
    serviceCount,
  });
  const shown = submitted ?? choices;
  const chosen = shown.find(({ person }) => person.id === chosenId) ?? null;
  const isTicked = (itemId: string) => startTicked !== turned.has(itemId);
  const savedIds = new Set(saved.edits.map(({ item }) => item.id));
  const changes = (chosen?.songs ?? []).flatMap(
    ({ item, change }): LeaderKeyChange[] =>
      canChangeKeys &&
      change !== null &&
      isTicked(item.id) &&
      !savedIds.has(item.id)
        ? [{ item, change }]
        : []
  );

  return {
    canChangeKeys,
    choices: shown,
    chosen,
    changes,
    failures,
    isSaving: running !== null,
    isScheduled: saved.isScheduled,
    personState: stepState(PERSON_STEP, running, saved.isScheduled),
    songState: (itemId: string) =>
      stepState(itemId, running, savedIds.has(itemId)),
    isTicked,
    choose: (personId: string) => {
      setChosenId(personId);
      setTurned(new Set());
    },
    turn: (itemId: string) => {
      setTurned((current) => {
        const next = new Set(current);
        if (!next.delete(itemId)) {
          next.add(itemId);
        }
        return next;
      });
    },
    submit: async () => {
      if (chosen === null) {
        return;
      }
      setSubmitted(shown);
      const isOnPlan = await save(
        {
          slot: {
            serviceTypeId,
            planId,
            teamId: position.teamId,
            teamName: position.teamName ?? "",
            positionId: position.id,
            positionName: position.name,
          },
          person: chosen.person,
        },
        changes
      );
      if (!isOnPlan) {
        setSubmitted(null);
      }
    },
  };
};

type LeaderForm = ReturnType<typeof useLeaderForm>;

/** The chosen person's songs, by service when the plan holds several in one order. */
const ChosenSongs = ({
  form,
  songs,
  serviceLabelOf,
}: {
  form: LeaderForm;
  songs: readonly LedSong[];
  serviceLabelOf: ReadonlyMap<string, string>;
}) => {
  const groups = new Map<string, LedSong[]>();
  for (const song of songs) {
    const label = serviceLabelOf.get(song.item.id) ?? "";
    const group = groups.get(label) ?? [];
    groups.set(label, group);
    group.push(song);
  }
  return (
    <div className="pt-1 pr-1.5 pb-3 pl-3.5">
      {[...groups].map(([label, group]) => (
        <div key={label}>
          {label === "" ? null : (
            <h3 className="text-muted-foreground pt-2 pl-9 text-xs">{label}</h3>
          )}
          {group.map((song) => (
            <SongRow
              key={song.item.id}
              song={song}
              canChange={form.canChangeKeys}
              ticked={form.isTicked(song.item.id)}
              onTick={() => {
                form.turn(song.item.id);
              }}
              state={form.songState(song.item.id)}
              failure={form.failures.get(song.item.id) ?? null}
              locked={form.isSaving}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

const LeaderRows = ({
  form,
  songCount,
  dateKey,
  serviceLabelOf,
}: {
  form: LeaderForm;
  songCount: number | null;
  dateKey: string;
  serviceLabelOf: ReadonlyMap<string, string>;
}) => {
  const { choices, chosen, isSaving, isScheduled } = form;
  if (choices.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        No one free
      </p>
    );
  }
  const refused = form.failures.get(PERSON_STEP);
  return choices.map((choice) => {
    const isChosen = chosen?.person.id === choice.person.id;
    return (
      <div key={choice.person.id}>
        <PersonRow
          choice={choice}
          songCount={songCount}
          dateKey={dateKey}
          chosen={isChosen}
          state={isChosen ? form.personState : "idle"}
          locked={isSaving || isScheduled}
          onChoose={() => {
            form.choose(choice.person.id);
          }}
        />
        {isChosen && refused !== undefined ? (
          <p className="text-destructive px-1.5 pt-1 text-xs">{refused}</p>
        ) : null}
        {isChosen && chosen.songs.length > 0 ? (
          <ChosenSongs
            form={form}
            songs={chosen.songs}
            serviceLabelOf={serviceLabelOf}
          />
        ) : null}
      </div>
    );
  });
};

const LeaderSearch = ({
  seat,
  onSaved,
}: {
  seat: PickerSeat;
  onSaved: () => void;
}) => {
  const { serviceTypeId, planId, dateKey, position } = seat;
  const { query, candidates, free, away } = useSeatPeople(seat);
  const { choices, songCount, status, failure } = useLeadSongs({
    serviceTypeId,
    planId,
    position: { name: position.name, teamName: position.teamName ?? "" },
    people: free,
    candidates,
  });
  const { serviceCount, labelOf } = useServiceLabels(seat);
  const form = useLeaderForm(seat, choices, serviceCount, onSaved);
  const { chosen, changes, isSaving, isScheduled } = form;

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-md:px-2.5 md:-mx-1.5 md:max-h-[60dvh]">
        <QueryDataBoundary query={query} title="Couldn’t load who is free">
          {failure === null ? null : (
            <div className="px-1.5 pb-2">
              <InlineRetry
                label="Couldn’t load what they led."
                failure={failure}
              />
            </div>
          )}
          {/* What someone led settles the order, so the list waits for it. */}
          {status === "loading" && chosen === null ? (
            <SeatChoicesSkeleton />
          ) : (
            <div className="flex flex-col gap-0.5">
              <LeaderRows
                form={form}
                songCount={
                  status === "failed" || songCount === 0 ? null : songCount
                }
                dateKey={dateKey}
                serviceLabelOf={labelOf}
              />
              {away.length === 0 ? null : (
                <p className="text-muted-foreground px-1.5 pt-3 text-xs">
                  Away:{" "}
                  <ReplayMask>
                    {away.map(({ fullName }) => fullName).join(", ")}
                  </ReplayMask>
                </p>
              )}
            </div>
          )}
        </QueryDataBoundary>
      </div>
      <ResponsiveDialogFooter>
        <Button
          type="button"
          disabled={
            chosen === null || isSaving || (isScheduled && changes.length === 0)
          }
          onClick={() => {
            void form.submit();
          }}
        >
          {isSaving ? <Spinner /> : null}
          <span className="max-[19rem]:text-xs">
            {isSaving ? "Saving" : saveLabel(changes.length, isScheduled)}
          </span>
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
};

/** Compares who could take a seat by the songs they led, and schedules one with their keys. */
const LeaderSearchDialog = ({
  seat,
  open,
  onOpenChange,
}: {
  seat: PickerSeat;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent desktopClassName="sm:max-w-lg">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Find a leader</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {`${formatCalendarDateLabel(new Date(seat.dateKey), timeZone, "weekdayMonthDay")}. “Led” is a song on a plan where they were ${positionForAnyService(seat.position.name)}, in the past year.`}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <LeaderSearch
          seat={seat}
          onSaved={() => {
            onOpenChange(false);
          }}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default LeaderSearchDialog;

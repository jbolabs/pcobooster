import { withPosition } from "@pcobooster/planning-center-models/add-position";
import type { NewPosition } from "@pcobooster/planning-center-models/add-position";
import { partitionPeopleForRecommendationStrip } from "@pcobooster/planning-center-models/recommendation-strip-order";
import { getPositionNotificationStates } from "@pcobooster/planning-center-models/scheduling-notifications";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import { summarizeTeamTiredness } from "@pcobooster/planning-center-models/tiredness";
import type {
  FilledPositionPerson,
  PersonWithAvailability,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useReducer, useState } from "react";
import { Settings } from "react-native";

import { refreshWhileOnline } from "../../app-shell/connection";
import {
  failureMessage,
  sharedReads,
  useProductClient,
} from "../../app-shell/queries";
import {
  useVisibleQuery as useQuery,
  useVisibleReadSignal,
} from "../../app-shell/visible-queries";
import { showActionSheet } from "../../components/action-sheet";
import { playHaptic } from "../../design/haptics";
import { useOrgTimeZone } from "../../lib/environment";
import { useOfferUndo } from "../../lib/undo";
import { rosterAccess } from "../plan/access";
import type { AssignPerson } from "../plan/assign-person";
import type { RosterAssignment } from "../plan/assignment";
import { rosterAssignment } from "../plan/assignment";
import { planReads } from "../plan/reads";
import type { PlanIds } from "../plan/reads";
import type { PersonStatus } from "../plan/roster";
import { openSlots } from "../plan/roster";
import { usePlanWriter } from "../plan/use-plan-writer";
import type { LeaderKeyChange } from "../plan/writes";
import {
  assignFailureMessage,
  currentSlot,
  keysLabel,
  nextOpenSlot,
  reconcileRoster,
  resolveSlot,
  rosterPersonFor,
  slotKey,
} from "./presentation";
import type { ResolvedSlot } from "./presentation";
import { warmCandidates } from "./reads";
import { assignViewReducer, initialViewState } from "./state";
import { useCandidates } from "./use-candidates";
import { useLedSongs } from "./use-led-songs";
import { useSongsDone } from "./use-songs-done";

const HISTORY_KEY = "schedule-show-history";
export const useAssignModel = ({
  ids,
  groups,
  date,
  teamId,
  positionId,
}: {
  ids: PlanIds;
  groups: TeamPositionGroup[];
  date: Date;
  teamId?: string;
  positionId?: string;
}) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const readSignal = useVisibleReadSignal();
  const zone = useOrgTimeZone();
  const writer = usePlanWriter(ids);
  const [view, dispatch] = useReducer(
    assignViewReducer,
    resolveSlot(groups, teamId, positionId),
    initialViewState
  );
  const { opened, filter, selected, errors, offersNext } = view;
  const setFilter = useCallback(
    (text: string) => {
      dispatch({ kind: "filter", text });
    },
    [dispatch]
  );
  const setSelected = (id: string | null) => {
    dispatch({ kind: "inspect", id });
  };
  const dismissNext = useCallback(() => {
    dispatch({ kind: "dismissNext" });
  }, [dispatch]);
  const slot =
    opened === undefined
      ? resolveSlot(groups, teamId, positionId)
      : currentSlot(groups, opened);
  const [history, setHistory] = useState(
    () => Settings.get(HISTORY_KEY) !== false
  );
  /** From the stored value, so a header button rendered before the last toggle still flips it. */
  const toggleHistory = () => {
    const next = Settings.get(HISTORY_KEY) === false;
    Settings.set({ [HISTORY_KEY]: next });
    setHistory(next);
    playHaptic("selection");
  };
  const [adding, setAdding] = useState<"position" | "team" | null>(null);
  const [searching, setSearching] = useState(false);
  const [scheduling, setScheduling] = useState<ReadonlySet<string>>(new Set());
  const offerUndo = useOfferUndo();
  const [refreshing, setRefreshing] = useState(false);
  const access = useQuery(sharedReads.access(context));
  const accounts = useQuery(sharedReads.accounts(context));
  const features = useQuery(sharedReads.features(context));
  const { canScheduleTeam, notice } = rosterAccess(
    access.data,
    ids.serviceTypeId,
    accounts.data?.demo ?? false
  );
  const canSearch =
    access.data === undefined || access.data.people.status === "granted";
  const slotInput =
    slot === undefined ||
    (slot.position.source !== undefined &&
      slot.position.source !== "team_position")
      ? null
      : {
          ...ids,
          teamId: slot.group.teamId,
          positionId: slot.position.id,
          date: date.toISOString(),
          timePreferenceOptionId: slot.position.timePreferenceOptionId,
        };
  const candidates = useCandidates(slotInput);
  const people =
    slot === undefined ? [] : reconcileRoster(candidates.people, slot.position);
  const partition = partitionPeopleForRecommendationStrip(people, {
    settled: candidates.complete,
  });
  const songsDone = useSongsDone(
    {
      ids,
      date,
      teamName: slot?.group.teamName ?? "",
      positionName: slot?.position.name ?? "",
    },
    partition.candidates.map(({ id }) => id)
  );
  const detail = people.find((person) => person.id === selected);
  const ledSongs = useLedSongs({
    ids,
    slot,
    date,
    person:
      detail !== undefined && partition.candidates.includes(detail)
        ? detail
        : undefined,
    candidates: people,
  });
  if (slot === undefined) {
    return null;
  }
  const matched = (person: PersonWithAvailability) =>
    matchesSearchText(filter, person.fullName);
  const addable = partition.candidates.filter(matched);
  const unavailable = partition.exceptions.filter(matched);
  const canSchedule = canScheduleTeam(slot.position.teamId);
  const next = nextOpenSlot(
    groups.filter(
      ({ teamId: id }) => id === slot.group.teamId || canScheduleTeam(id)
    ),
    slot
  );
  const notificationStates = getPositionNotificationStates(
    groups,
    slot.group.teamId,
    slot.position.id
  );
  /** Their assignment here has a prepared, unsent scheduling email (by person id). */
  const notNotified = (personId: string) =>
    notificationStates.get(personId) === "unsent";
  const offRoster = (slot.position.filledPeople ?? []).filter(
    (person) => !partition.onSlot.some((entry) => entry.id === person.personId)
  );
  const selectSlot = (target: ResolvedSlot) => {
    playHaptic("selection");
    dispatch({ kind: "position", slot: target });
    if (target.position.source === "custom") {
      return;
    }
    void warmCandidates(
      context,
      cache,
      {
        ...ids,
        teamId: target.group.teamId,
        positionId: target.position.id,
        date: date.toISOString(),
      },
      readSignal()
    );
  };
  const add = (person: AssignPerson, oneOff = false) => {
    if (!canSchedule || scheduling.has(person.id)) {
      return;
    }
    const wasOpen = openSlots(slot.position);
    setScheduling((previous) => new Set([...previous, person.id]));
    void (async () => {
      const result = await writer.assign(
        person,
        slot.position,
        slot.group.teamName,
        oneOff || slot.position.source === "custom"
      );
      setScheduling((previous) => {
        const value = new Set(previous);
        value.delete(person.id);
        return value;
      });
      dispatch({
        kind: "assigned",
        selection: slotKey(slot),
        id: person.id,
        error:
          result instanceof Error
            ? assignFailureMessage(result, failureMessage)
            : null,
        offersNext:
          result === "scheduled" && wasOpen === 1 && next !== undefined,
      });
    })();
  };
  /** Adds them with the keys they lead in, and one Undo for both. */
  const addWithKeys = (
    person: AssignPerson,
    changes: readonly LeaderKeyChange[]
  ) => {
    if (!canSchedule || scheduling.has(person.id)) {
      return;
    }
    // Undo floats where the next-open offer does.
    dismissNext();
    playHaptic("success");
    offerUndo(
      `Added ${person.fullName} and changed ${keysLabel(changes.length)}`,
      writer.assignLeaderWithUndo(
        person,
        slot.position,
        slot.group.teamName,
        changes
      )
    );
  };
  const assignmentFor = (person: FilledPositionPerson) =>
    rosterAssignment(ids, slot.position, person);
  const rosterPerson = (person: PersonWithAvailability) => {
    const scheduled = rosterPersonFor(person, slot.position);
    return scheduled === undefined ? undefined : assignmentFor(scheduled);
  };
  const editCandidate = async (
    assignment: RosterAssignment,
    status: PersonStatus
  ) => {
    playHaptic(status === "declined" ? "warning" : "selection");
    await writer.setStatus(assignment, status);
  };
  /** Takes someone off the position at once, with Undo in place of a question. */
  const unschedule = (assignment: RosterAssignment | undefined) => {
    if (assignment === undefined) {
      return;
    }
    // Undo floats where the next-open offer does.
    dismissNext();
    offerUndo(
      `Unscheduled ${assignment.person.name}`,
      writer.removeWithUndo(assignment)
    );
  };
  const showStatus = (assignment: RosterAssignment | undefined) => {
    if (assignment === undefined || !canSchedule) {
      return;
    }
    showActionSheet(
      {
        title: assignment.person.name,
        options: ["Cancel", "Confirmed", "Pending", "Declined", "Unschedule"],
        cancelButtonIndex: 0,
        destructiveButtonIndex: [3, 4],
      },
      (index) => {
        const statuses = ["confirmed", "pending", "declined"] as const;
        const status = statuses[index - 1];
        if (status !== undefined) {
          void editCandidate(assignment, status);
        }
        if (index === 4) {
          setSelected(null);
          unschedule(assignment);
        }
      }
    );
  };
  const refresh = () => {
    writer.sendHeld();
    setRefreshing(true);
    void (async () => {
      try {
        await refreshWhileOnline(
          async () =>
            await Promise.all([
              candidates.refresh(),
              cache.invalidateQueries({
                queryKey: planReads.groups(context, ids).queryKey,
              }),
            ])
        );
      } catch {
        setRefreshing(false);
        return;
      }
      setRefreshing(false);
    })();
  };
  const addPosition = (added: NewPosition) => {
    const position = writer.addPosition(added);
    selectSlot({
      group: {
        teamId: added.teamId,
        teamName: added.teamName,
        positions: [position],
      },
      position,
    });
    setAdding(null);
  };
  return {
    adding,
    setAdding,
    addPosition,
    // A position just added is only on this phone, so a refresh must not take the open one away.
    groups: withPosition(groups, slot.position, slot.group.teamName),
    date,
    zone,
    slot,
    history,
    toggleHistory,
    filter,
    setFilter,
    setSelected,
    searching,
    setSearching,
    scheduling,
    errors,
    offersNext,
    dismissNext,
    unschedule,
    refreshing,
    writer,
    features,
    canSchedule,
    canSearch,
    notice,
    candidates,
    partition,
    addable,
    unavailable,
    songsDone,
    ledSongs,
    tiredness: summarizeTeamTiredness(people),
    next,
    detail,
    offRoster,
    notNotified,
    selectSlot,
    add,
    addWithKeys,
    assignmentFor,
    rosterPerson,
    editCandidate,
    showStatus,
    refresh,
  };
};
export type AssignModel = NonNullable<ReturnType<typeof useAssignModel>>;

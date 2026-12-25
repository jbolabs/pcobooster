import { failureMessage } from "@pcobooster/client/product-client";
import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  invertPlanItemEdit,
  keyEditOf,
  reapplyPlanItemEdit,
} from "@pcobooster/planning-center-models/plan-item-edit";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import type { KeyChange } from "@pcobooster/planning-center-models/plan-leaders";
import type {
  PlanItem,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";

import { planItemEditMutationOptions } from "@/lib/plan-item-edit-writes";
import { queryKeys } from "@/lib/query-keys";
import {
  cachedPositions,
  checkOpenSpots,
} from "@/lib/schedule/check-open-spots";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
  removePlanPersonMutationOptions,
} from "@/lib/schedule/plan-person-writes";
import type { AssignPersonInput } from "@/lib/schedule/plan-person-writes";

/** The step that adds the person; every other step is a song's item id. */
export const PERSON_STEP = "person";

type Slot = AssignPersonInput["slot"];

export interface LeaderKeyChange {
  readonly item: PlanItem;
  readonly change: KeyChange;
}

/** What Planning Center has accepted so far, kept across a retry so Undo covers all of it. */
export interface SavedLeader {
  readonly isScheduled: boolean;
  /** Null when they turned out to be on the plan already, so there is nothing to take off. */
  readonly planPersonId: string | null;
  readonly positionsBefore: readonly TeamPositionGroup[] | undefined;
  readonly edits: readonly PlanItemEdit[];
}

export const NOTHING_SAVED: SavedLeader = {
  isScheduled: false,
  planPersonId: null,
  positionsBefore: undefined,
  edits: [],
};

export interface LeaderRun {
  readonly saved: SavedLeader;
  /** Why a step didn't save, by step. */
  readonly failures: ReadonlyMap<string, string>;
}

const inSequence = async <T>(
  [next, ...rest]: readonly T[],
  run: (item: T) => Promise<void>
): Promise<void> => {
  if (next !== undefined) {
    await run(next);
    await inSequence(rest, run);
  }
};

const currentItem = (
  queryClient: QueryClient,
  { serviceTypeId, planId }: Slot,
  item: PlanItem
): PlanItem =>
  queryClient
    .getQueryData<PlanItem[]>(queryKeys.planItems(serviceTypeId, planId))
    ?.find(({ id }) => id === item.id) ?? item;

/** The three writes to Planning Center, each of which rejects when it is refused. */
export interface LeaderWrites {
  /** Resolves to the plan person's id, when Planning Center gave one. */
  readonly addPerson: (input: AssignPersonInput) => Promise<string | null>;
  readonly saveEdit: (slot: Slot, edit: PlanItemEdit) => Promise<void>;
  readonly removePerson: (
    input: AssignPersonInput,
    planPersonId: string
  ) => Promise<void>;
}

const leaderWrites = (queryClient: QueryClient): LeaderWrites => {
  const mutations = queryClient.getMutationCache();
  return {
    addPerson: async (input) => {
      const { data } = await mutations
        .build(queryClient, assignPersonMutationOptions(queryClient))
        .execute(input);
      return isNonEmptyString(data.id) ? data.id : null;
    },
    saveEdit: async ({ serviceTypeId, planId }, edit) => {
      await mutations
        .build(
          queryClient,
          planItemEditMutationOptions(queryClient, { serviceTypeId, planId })
        )
        .execute(edit);
    },
    removePerson: async ({ slot, person }, planPersonId) => {
      await mutations
        .build(queryClient, removePlanPersonMutationOptions(queryClient))
        .execute({ planPersonId, context: { ...slot, personId: person.id } });
    },
  };
};

/**
 * Adds the person, then changes the keys one at a time. Keys are for this person, so none change
 * when they can't be added; a key that is refused doesn't stop the others.
 */
export const scheduleLeader = async (
  queryClient: QueryClient,
  input: AssignPersonInput,
  changes: readonly LeaderKeyChange[],
  before: SavedLeader,
  onStep: (step: string, saved: SavedLeader) => void,
  writes: LeaderWrites = leaderWrites(queryClient)
): Promise<LeaderRun> => {
  let saved = before;
  const failures = new Map<string, string>();
  if (!saved.isScheduled) {
    onStep(PERSON_STEP, saved);
    const positionsBefore = cachedPositions(queryClient, input.slot);
    try {
      const planPersonId = await writes.addPerson(input);
      saved = {
        ...saved,
        isScheduled: true,
        planPersonId,
        positionsBefore,
      };
    } catch (error) {
      if (!(error instanceof AlreadyScheduled)) {
        failures.set(
          PERSON_STEP,
          error instanceof Error
            ? formatScheduleClientError(error)
            : "Couldn’t schedule them."
        );
        return { saved, failures };
      }
      saved = { ...saved, isScheduled: true };
    }
  }
  await inSequence(changes, async ({ item, change }) => {
    onStep(item.id, saved);
    const edit = keyEditOf(
      currentItem(queryClient, input.slot, item),
      change.arrangement,
      change.key
    );
    try {
      await writes.saveEdit(input.slot, edit);
      saved = { ...saved, edits: [...saved.edits, edit] };
    } catch (error) {
      failures.set(
        item.id,
        error instanceof Error
          ? failureMessage(error, "Couldn’t change the key.")
          : "Couldn’t change the key."
      );
    }
  });
  return { saved, failures };
};

export interface LeaderUndo {
  readonly personStays: boolean;
  /** Songs that keep the new key. */
  readonly keysStay: readonly string[];
}

/**
 * Takes back what was saved. A key someone changed again since is left as it is, and Planning
 * Center can't take away a first key.
 */
export const undoLeader = async (
  queryClient: QueryClient,
  input: AssignPersonInput,
  { planPersonId, positionsBefore, edits }: SavedLeader,
  writes: LeaderWrites = leaderWrites(queryClient)
): Promise<LeaderUndo> => {
  const { slot } = input;
  const keysStay: string[] = [];
  await inSequence(edits, async (edit) => {
    const current = currentItem(queryClient, slot, edit.item);
    if (current.key?.id !== edit.draft.keyId) {
      return;
    }
    const inverse = invertPlanItemEdit(edit);
    if (inverse === null) {
      keysStay.push(current.title);
      return;
    }
    try {
      await writes.saveEdit(slot, reapplyPlanItemEdit(inverse, current));
    } catch {
      keysStay.push(current.title);
    }
  });
  if (planPersonId === null) {
    return { personStays: false, keysStay };
  }
  try {
    await writes.removePerson(input, planPersonId);
  } catch {
    return { personStays: true, keysStay };
  }
  if (positionsBefore !== undefined) {
    const { serviceTypeId, planId, teamId, positionId, positionName } = slot;
    await checkOpenSpots([
      {
        serviceTypeId,
        planId,
        before: positionsBefore,
        seats: [
          { teamId, positionId, positionName: positionName ?? "Position" },
        ],
      },
    ]);
  }
  return { personStays: false, keysStay };
};

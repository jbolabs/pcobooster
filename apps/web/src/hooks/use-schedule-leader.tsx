import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { ReplayMask } from "@/lib/replay-mask";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import type { AssignPersonInput } from "@/lib/schedule/plan-person-writes";
import {
  NOTHING_SAVED,
  PERSON_STEP,
  scheduleLeader,
  undoLeader,
} from "@/lib/schedule/schedule-leader";
import type {
  LeaderKeyChange,
  LeaderRun,
  SavedLeader,
} from "@/lib/schedule/schedule-leader";

const keysLabel = (count: number): string =>
  `${count} ${count === 1 ? "key" : "keys"}`;

interface LeaderProgress extends LeaderRun {
  /** The step being saved. */
  readonly running: string | null;
}

const NOT_STARTED: LeaderProgress = {
  saved: NOTHING_SAVED,
  failures: new Map(),
  running: null,
};

/** Saves a chosen leader and their keys, and says what was saved and what wasn't. */
export const useScheduleLeader = (onSaved: () => void) => {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(NOT_STARTED);
  const announcement = useRef<string | number | undefined>();

  const undo = async (input: AssignPersonInput, saved: SavedLeader) => {
    const { personStays, keysStay } = await undoLeader(
      queryClient,
      input,
      saved
    );
    if (personStays) {
      toast.error("Couldn’t undo. They are still on the plan.");
    }
    if (keysStay.length > 0) {
      toast.error(`Still in the new key: ${keysStay.join(", ")}`);
    }
  };

  const announce = (
    input: AssignPersonInput,
    { saved, failures }: LeaderRun
  ) => {
    const { person, slot } = input;
    const canUndo = saved.planPersonId !== null || saved.edits.length > 0;
    const added = (
      <>
        Added <ReplayMask>{person.fullName}</ReplayMask>
        {` to ${slot.positionName ?? "the plan"}`}
      </>
    );
    const options = {
      // Planning Center has no way for us to send its scheduling email.
      description: saved.planPersonId === null ? undefined : "Not notified yet",
      duration: REMOVAL_UNDO_WINDOW_MS,
      action: canUndo
        ? {
            label: "Undo",
            onClick: () => {
              // The dialog may still list what failed; it can't be tried again after this.
              onSaved();
              void undo(input, saved);
            },
          }
        : undefined,
    };
    if (failures.size > 0) {
      announcement.current = toast.error(
        <>
          {added}. {keysLabel(failures.size)} didn’t change.
        </>,
        options
      );
      return;
    }
    toast(
      saved.edits.length === 0 ? (
        added
      ) : (
        <>
          {added} and changed {keysLabel(saved.edits.length)}
        </>
      ),
      options
    );
  };

  /** Resolves to whether they are on the plan. */
  const save = async (
    input: AssignPersonInput,
    changes: readonly LeaderKeyChange[]
  ): Promise<boolean> => {
    // On a retry, its Undo would cover only what was saved before.
    if (announcement.current !== undefined) {
      toast.dismiss(announcement.current);
    }
    const run = await scheduleLeader(
      queryClient,
      input,
      changes,
      progress.saved,
      (running, saved) => {
        setProgress({ saved, running, failures: new Map() });
      }
    );
    setProgress({ ...run, running: null });
    const refused = run.failures.get(PERSON_STEP);
    if (refused !== undefined) {
      toast.error(refused);
      return false;
    }
    announce(input, run);
    if (run.failures.size === 0) {
      onSaved();
    }
    return true;
  };

  return { ...progress, save };
};

import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import { useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";

import {
  failureMessage,
  sharedReads,
  useProductClient,
} from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { playHaptic } from "../../design/haptics";
import { useToasts } from "../../lib/toasts";
import { useOfferUndo } from "../../lib/undo";
import { HeldWrite } from "../plan/held-write";
import { planReads } from "../plan/reads";
import { commitmentAnswers } from "./commitment-answers";
import type { Commitment, CommitmentChange } from "./commitment-answers";
import { commitmentPlan } from "./person-detail";
import type { MonthDay } from "./types";

/**
 * Changes someone's answers from their own page. Declining and unscheduling take the row away, so
 * those can be undone; leaving the page sends them, before their plan can be changed elsewhere.
 */
export const useCommitmentChanges = (person: {
  readonly id: string;
  readonly name: string;
}) => {
  const read = useProductClient();
  const cache = useQueryClient();
  const access = useVisibleQuery(planReads.access(read));
  const accounts = useVisibleQuery(sharedReads.accounts(read));
  const toasts = useToasts();
  const offerUndo = useOfferUndo();
  const isFocused = useIsFocused();
  const held = useRef<HeldWrite | null>(null);
  useEffect(() => {
    if (!isFocused) {
      held.current?.send();
    }
    return () => {
      held.current?.send();
    };
  }, [isFocused]);

  return {
    /** The assignment behind a row, when this account can change it. */
    commitment: (entry: MonthDay): Commitment | null => {
      const plan = commitmentPlan(entry);
      return entry.planPersonId === undefined ||
        plan === null ||
        access.data === undefined ||
        accounts.data === undefined ||
        accounts.data.demo ||
        !serviceTypeAbilities(access.data, plan.serviceTypeId).scheduleLedTeams
        ? null
        : { plan, personId: person.id, planPersonId: entry.planPersonId };
    },
    change: (commitment: Commitment, change: CommitmentChange) => {
      const removes = change === "D" || change === "remove";
      const waiting = removes ? new HeldWrite() : undefined;
      void (async () => {
        try {
          await commitmentAnswers(cache).change(
            read,
            commitment,
            change,
            waiting
          );
        } catch (error) {
          toasts.showError("Couldn’t save this change.", {
            detail: failureMessage(
              error instanceof Error ? error : new Error("Unknown failure")
            ),
          });
        }
      })();
      if (waiting === undefined) {
        playHaptic("success");
        return;
      }
      held.current = waiting;
      offerUndo(
        change === "D"
          ? `Declined for ${person.name}`
          : `Unscheduled ${person.name}`,
        waiting
      );
    },
  };
};

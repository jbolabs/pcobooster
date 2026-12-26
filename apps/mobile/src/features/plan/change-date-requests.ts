import { failureMessage } from "@pcobooster/client/product-client";
import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import { Conflict } from "@pcobooster/contracts/faults/conflict";
import {
  HALF_TRADED,
  ON_BOTH_DATES,
} from "@pcobooster/contracts/http/schedule";
import type { ScheduleAssignInput } from "@pcobooster/contracts/http/schedule";

import type { AppClient } from "../../app-shell/app-client";
import type { PlanAnswer } from "./joint-request";

/** Adds someone to a new date and takes them off their old one. Answers for the old, then the new. */
export const sendMove = async (
  client: AppClient,
  leaves: { planId: string; planPersonId: string },
  input: ScheduleAssignInput
): Promise<readonly [PlanAnswer, PlanAnswer]> => {
  try {
    const { data } = await client.run((api) =>
      api.schedule.assign({ params: input, payload: { ...input, leaves } })
    );
    return [{}, { id: data.id }];
  } catch (error) {
    // They are on the new date all the same, so only the old one comes back.
    const isOnNewDate =
      error instanceof AlreadyScheduled ||
      (error instanceof Conflict && error.reason === ON_BOTH_DATES);
    if (isOnNewDate) {
      return [error, {}];
    }
    if (error instanceof Error) {
      return [null, error];
    }
    throw error;
  }
};

/** Has two people take each other's dates. Answers for each date. */
export const sendTrade = async (
  client: AppClient,
  first: ScheduleAssignInput,
  second: ScheduleAssignInput
): Promise<readonly [PlanAnswer, PlanAnswer]> => {
  const { serviceTypeId, teamId, teamName, positionName } = first;
  const { replaces } = first;
  const { replaces: alsoReplaces } = second;
  if (
    replaces === undefined ||
    alsoReplaces === undefined ||
    positionName === undefined
  ) {
    throw new Error("A trade needs someone to come off each date.");
  }
  try {
    await client.run((api) =>
      api.schedule.trade({
        params: { serviceTypeId },
        payload: {
          teamId,
          teamName,
          positionName,
          first: { ...first, replaces },
          second: { ...second, replaces: alsoReplaces },
        },
      })
    );
    return [{}, {}];
  } catch (error) {
    if (error instanceof Conflict && error.reason === HALF_TRADED) {
      return [{}, error];
    }
    // An assignment takes "already scheduled" for success, which a trade that stopped is not.
    if (error instanceof AlreadyScheduled) {
      return [new Error(failureMessage(error, "Couldn’t trade dates.")), null];
    }
    if (error instanceof Error) {
      return [error, null];
    }
    throw error;
  }
};

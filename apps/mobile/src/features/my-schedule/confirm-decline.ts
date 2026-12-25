import {
  blockoutEffects,
  formatDayKey,
} from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import { Alert } from "react-native";

import type { MyScheduleEntry } from "./data";

const names = (entries: readonly MyScheduleEntry[]): string =>
  [...new Set(entries.map((entry) => entry.serviceTypeName))].join(" and ");

/** What blocking the service's day does besides declining it: other requests and services. */
const blockingNote = (
  day: string,
  others: readonly MyScheduleEntry[],
  orgTimeZone: string
): string => {
  const { declined, kept } = blockoutEffects(
    { startDay: day, endDay: day },
    others,
    orgTimeZone
  );
  return [
    declined.length === 0
      ? ""
      : ` Blocking the day also declines ${names(declined)}.`,
    kept.length === 0 ? "" : ` You’ll still be serving at ${names(kept)}.`,
  ].join("");
};

/** Asks once before declining, with an optional reason for the leader. */
export const requestDecline = (
  { service, positions }: MyScheduleService<MyScheduleEntry>,
  {
    blockDay,
    entries,
    orgTimeZone,
    onDecline,
    onOpenPlanningCenter,
  }: {
    /** The service's day, null when it is blocked already or that isn't known. */
    blockDay: string | null;
    /** The person's whole schedule. */
    entries: readonly MyScheduleEntry[];
    orgTimeZone: string;
    onDecline: (reason: string | undefined, alsoBlocks: boolean) => void;
    /** Planning Center declines only some of a service's times; offered when the team allows it. */
    onOpenPlanningCenter: () => void;
  }
): void => {
  const positionIds = new Set(positions.map(({ id }) => id));
  const others = entries.filter(({ id }) => !positionIds.has(id));
  const declineWith =
    (alsoBlocks: boolean) =>
    (reason?: string): void => {
      const trimmed = reason?.trim() ?? "";
      onDecline(trimmed === "" ? undefined : trimmed, alsoBlocks);
    };
  Alert.prompt(
    `Decline ${service.serviceTypeName}?`,
    `Only your leader can add you back. You can add a reason.${
      blockDay === null ? "" : blockingNote(blockDay, others, orgTimeZone)
    }`,
    [
      { text: "Cancel", style: "cancel" },
      ...(positions.some(({ canAnswerByTime }) => canAnswerByTime)
        ? [
            {
              text: "Decline some times…",
              onPress: onOpenPlanningCenter,
            },
          ]
        : []),
      {
        text: "Decline",
        style: "destructive",
        onPress: declineWith(false),
      },
      ...(blockDay === null
        ? []
        : [
            {
              text: `Decline and block ${formatDayKey(blockDay)}`,
              style: "destructive" as const,
              onPress: declineWith(true),
            },
          ]),
    ],
    "plain-text"
  );
};

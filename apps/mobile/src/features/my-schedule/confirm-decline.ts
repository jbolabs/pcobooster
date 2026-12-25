import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import { Alert } from "react-native";

import type { MyScheduleEntry } from "./data";

/** Asks once before declining, with an optional reason for the leader. */
export const requestDecline = (
  { service, positions }: MyScheduleService<MyScheduleEntry>,
  {
    onDecline,
    onOpenPlanningCenter,
  }: {
    onDecline: (reason: string | undefined) => void;
    /** Planning Center declines only some of a service's times; offered when the team allows it. */
    onOpenPlanningCenter: () => void;
  }
): void => {
  Alert.prompt(
    `Decline ${service.serviceTypeName}?`,
    "Only your leader can add you back. You can add a reason.",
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
        onPress: (reason?: string) => {
          const trimmed = reason?.trim() ?? "";
          onDecline(trimmed === "" ? undefined : trimmed);
        },
      },
    ],
    "plain-text"
  );
};

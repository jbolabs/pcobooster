import { planSchema } from "@pcobooster/contracts/http/catalog";
import { mySchedulePageSchema } from "@pcobooster/contracts/http/people-schemas";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import { mutableArray } from "@pcobooster/contracts/http/schema";
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { Plan } from "@pcobooster/planning-center-models/types";
import type { InfiniteData } from "@tanstack/react-query";
import { Schema } from "effect";

import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import type { SavedAnswer } from "@/lib/stored-json";

/** The agenda's first window, the one Services opens on; one is saved per service type. */
const firstWindows = createSavedAnswerCache(
  "agenda-window-v1",
  Schema.Struct({ startDay: Schema.String, plans: mutableArray(planSchema) })
);

const FIRST_WINDOW_DAYS = 30;

export const writeSavedAgendaWindow = (
  serviceTypeId: string,
  startDay: string,
  plans: Plan[]
): void => {
  firstWindows.write(serviceTypeId, { startDay, plans });
};

/**
 * The saved plans for the window starting `startDay`. A window saved on an earlier day still
 * shows the days it shares with this one; its last days are missing, so it counts as stale.
 */
export const readSavedAgendaWindow = (
  serviceTypeId: string,
  startDay: string,
  orgTimeZone: string
): SavedAnswer<Plan[]> | undefined => {
  const saved = firstWindows.read(serviceTypeId);
  if (saved === undefined) {
    return undefined;
  }
  const { plans, startDay: savedStartDay } = saved.data;
  if (savedStartDay === startDay) {
    return { savedAt: saved.savedAt, data: plans };
  }
  if (
    savedStartDay > startDay ||
    startDay >= addCalendarDaysToDayKey(savedStartDay, FIRST_WINDOW_DAYS)
  ) {
    return undefined;
  }
  return {
    savedAt: 0,
    data: plans.filter(
      (plan) =>
        plan.sortDate !== undefined &&
        formatCalendarDayInTimeZone(plan.sortDate, orgTimeZone) >= startDay
    ),
  };
};

/** The plans Recent sets opens on, saved per service type. */
export const savedSetPlans = createSavedAnswerCache(
  "recent-sets-v1",
  mutableArray(planSchema)
);

const mySchedules = createSavedAnswerCache(
  "my-schedule-v1",
  mutableArray(mySchedulePageSchema)
);
/** One signed-in person per account, and switching accounts clears saved answers. */
const MY_SCHEDULE_ID = "me";

/** Saves the whole schedule; a partly loaded one would hide later services. */
export const writeSavedMySchedule = (pages: MySchedulePage[]): void => {
  if (pages.at(-1)?.nextOffset === null) {
    mySchedules.write(MY_SCHEDULE_ID, pages);
  }
};

export const readSavedMySchedule = ():
  | SavedAnswer<InfiniteData<MySchedulePage, number>>
  | undefined => {
  const saved = mySchedules.read(MY_SCHEDULE_ID);
  if (saved === undefined) {
    return undefined;
  }
  const pages = saved.data;
  return {
    savedAt: saved.savedAt,
    data: {
      pages,
      // Each page was asked for with the offset the one before it answered.
      pageParams: pages.map((_, index) => pages[index - 1]?.nextOffset ?? 0),
    },
  };
};

export const clearSavedMySchedule = (): void => {
  mySchedules.clear();
};

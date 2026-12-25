import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import type { PlanningCenterAccessSnapshot } from "@pcobooster/planning-center-models/access";

/** The welcome: a few pointers on Services, chosen by what the person does there. */
export interface WelcomeStep {
  /** The `data-tour` value of the element it points at; steps without one on screen are left out. */
  readonly target: "plan" | "weeks" | "search" | "my-schedule" | "menu";
  readonly title: string;
  readonly body: string;
  readonly side: "right" | "bottom";
}

const mySchedule = {
  title: "My schedule",
  body: "Requests to answer, songs to learn, and the days you can’t serve.",
} as const;

/** The sidebar’s link on wide screens; on phones, the menu that holds it. */
const myScheduleSteps: readonly WelcomeStep[] = [
  { ...mySchedule, target: "my-schedule", side: "right" },
  {
    target: "menu",
    title: "Menu",
    body: "My schedule is in here: requests to answer, songs to learn, and the days you can’t serve.",
    side: "bottom",
  },
];

export const plannerWelcome: readonly WelcomeStep[] = [
  {
    target: "plan",
    title: "Your plans",
    body: "Open one to fill its lineup and build its order. Everything saves to Planning Center.",
    side: "bottom",
  },
  {
    target: "weeks",
    title: "Weeks",
    body: "The next few weeks side by side, to see who’s on and what’s open.",
    side: "bottom",
  },
  {
    target: "search",
    title: "Search",
    body: "Find any plan, song or person. Add a date to a song’s name, like “goodness jan 10”, to put it on that plan.",
    side: "right",
  },
  ...myScheduleSteps,
];

export const volunteerWelcome: readonly WelcomeStep[] = [
  ...myScheduleSteps,
  {
    target: "plan",
    title: "Your plans",
    body: "Open one to see who’s on, the order and its songs.",
    side: "bottom",
  },
];

/** Whether the person edits or schedules any service, or only serves; yes when it isn't known. */
export const plansAnyService = (
  snapshot: PlanningCenterAccessSnapshot
): boolean =>
  snapshot.services.status !== "granted" ||
  snapshot.services.serviceTypes.some(({ id }) => {
    const { editPlans, scheduleLedTeams } = serviceTypeAbilities(snapshot, id);
    return editPlans || scheduleLedTeams;
  });

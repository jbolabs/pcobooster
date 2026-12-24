import type {
  EnabledFeatures,
  FeatureFlagName,
} from "@pcobooster/contracts/features";
import type { PlanView } from "@pcobooster/planning-center-models/plan-overview";
import { notFound } from "@tanstack/react-router";

export const planViews: readonly PlanView[] = [
  "overview",
  "assign",
  "lineup",
  "plan",
  "times",
  "practice",
];

/**
 * Phones fold Assign into Lineup, as the iOS app does: Lineup is the position list there,
 * and Assign only opens for one position's candidates.
 */
export const phonePlanViews: readonly PlanView[] = planViews.filter(
  (view) => view !== "assign"
);

/** Opens from a button in the plan's header, so it has no tab among the views. */
const untabbedPlanViews: readonly PlanView[] = ["brief"];

/** Views still behind a feature flag: they're listed and open only where it's on. */
export const planViewFeatures: Partial<Record<PlanView, FeatureFlagName>> = {
  practice: "practice",
};

/** Whether a visitor can open a view; a flagged view stays hidden until the flags answer. */
export const planViewEnabled = (
  view: PlanView,
  features?: EnabledFeatures
): boolean => {
  const flag = planViewFeatures[view];
  return flag === undefined || features?.[flag] === true;
};

/** The phone tab a view lives under. */
export const phonePlanViewTab = (view: PlanView): PlanView =>
  view === "assign" ? "lineup" : view;

const planViewLabels: Record<PlanView, string> = {
  overview: "Overview",
  assign: "Assign",
  lineup: "Lineup",
  plan: "Plan",
  times: "Times",
  practice: "Practice",
  brief: "Brief",
};

export const getPlanViewLabel = (view: PlanView): string =>
  planViewLabels[view];

export const isPlanView = (value: string): value is PlanView =>
  [...planViews, ...untabbedPlanViews].some((view) => view === value);

type AssertPlanView = (value: string) => asserts value is PlanView;

/** Unknown views render the not-found page, as the route never existed. */
export const assertPlanView: AssertPlanView = (value) => {
  if (!isPlanView(value)) {
    notFound({ throw: true });
  }
};

export interface PlanRoute {
  serviceTypeId: string;
  planId: string;
  view: PlanView;
}

const planRoutePattern =
  /^\/services\/(?<serviceTypeId>[^/]+)\/plans\/(?<planId>[^/]+)\/(?<view>[^/]+)$/u;

const decodeSegment = (segment: string): string | null => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
};

/** Reads a plan workspace path, such as a `planUrl` from the API, into route params. */
export const parsePlanRoute = (pathname: string): PlanRoute | null => {
  const match = planRoutePattern.exec(pathname);
  if (!match) {
    return null;
  }
  const [, encodedServiceTypeId, encodedPlanId, view] = match;
  const serviceTypeId = decodeSegment(encodedServiceTypeId);
  const planId = decodeSegment(encodedPlanId);
  if (serviceTypeId === null || planId === null || !isPlanView(view)) {
    return null;
  }
  return { serviceTypeId, planId, view };
};

export type AppSection = "services" | "my-schedule" | "people" | "songs";

/** The section a path belongs to, or null for a path no section owns (a page not found). */
export const getAppSection = (pathname: string): AppSection | null => {
  if (pathname.startsWith("/my-schedule")) {
    return "my-schedule";
  }
  if (pathname.startsWith("/people")) {
    return "people";
  }
  if (pathname.startsWith("/songs")) {
    return "songs";
  }
  return pathname.startsWith("/services") ? "services" : null;
};

const appSectionLabels: Record<AppSection, string> = {
  services: "Services",
  "my-schedule": "My schedule",
  people: "People",
  songs: "Songs",
};

export const getAppSectionLabel = (section: AppSection | null): string =>
  section === null ? "" : appSectionLabels[section];

export interface SongSubpage {
  readonly songId: string;
  readonly label: "Chart";
}

export interface DetailRoute {
  parentHref: "/people" | "/services" | "/songs";
  parentLabel: string;
  /** The page's label until something better (such as a person's name) is known. */
  label: string;
  /** The person a People detail page shows, so the breadcrumb can name them. */
  personId: string | null;
  /** The song a Songs detail page shows, so the breadcrumb can name it. */
  songId: string | null;
  /** A page under a song's page (its chart): one more breadcrumb segment, back to the song. */
  songSubpage: SongSubpage | null;
}

const personDetailPattern = /^\/people\/(?<personId>[^/]+)/u;
const weeksPattern = /^\/services\/[^/]+\/?$/u;
const songDetailPattern = /^\/songs\/(?<songId>[^/]+)(?<chart>\/chart)?\/?$/u;

/** Detail pages that sit one level under a top-level section. */
export const parseDetailRoute = (pathname: string): DetailRoute | null => {
  const personMatch = personDetailPattern.exec(pathname);
  const encodedPersonId = personMatch?.groups?.personId;
  if (encodedPersonId !== undefined) {
    return {
      parentHref: "/people",
      parentLabel: "People",
      label: "Person",
      personId: decodeSegment(encodedPersonId),
      songId: null,
      songSubpage: null,
    };
  }
  if (weeksPattern.test(pathname)) {
    return {
      parentHref: "/services",
      parentLabel: "Services",
      label: "Weeks",
      personId: null,
      songId: null,
      songSubpage: null,
    };
  }
  const songGroups = songDetailPattern.exec(pathname)?.groups;
  const encodedSongId = songGroups?.songId;
  if (encodedSongId !== undefined) {
    const songId = decodeSegment(encodedSongId);
    return {
      parentHref: "/songs",
      parentLabel: "Songs",
      label: "Song",
      personId: null,
      songId,
      songSubpage:
        songGroups?.chart === undefined || songId === null
          ? null
          : { songId, label: "Chart" },
    };
  }
  return null;
};

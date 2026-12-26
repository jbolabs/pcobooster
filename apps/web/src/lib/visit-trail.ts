import type { ParsedLocation, RouterHistory } from "@tanstack/react-router";

import type { PeopleDashboardScope } from "@/lib/people-dashboard";

/** What pages keep for a return to them; each page's names start with its section. */
export interface KeptState {
  /** The row chosen in a plan's order. */
  "plan.row": string | null;
  /** Whether that row's details are open. */
  "plan.details": boolean;
  /** The calendar's month, `YYYY-MM`. */
  "mySchedule.month": string;
  /** Whether every service coming up is listed, not only the next few. */
  "mySchedule.showsAll": boolean;
  "services.search": string;
  /** Whether the search has been taken to past services too. */
  "services.past": boolean;
  "services.windows": { anchor: Date; future: number; history: number };
  "people.search": string;
  "people.sort": "name" | "lastServed" | "tiredness";
  "people.loadedMore": { scope: PeopleDashboardScope; count: number };
  "people.day": number | null;
  /** The day the weeks of "Teams I lead" start from, by service type. */
  "weeks.ledFrom": Readonly<Record<string, string | undefined>>;
  "songs.search": string;
  /** How far back the rotation goes, in pages of services. */
  "songs.rotation": number;
  /** How far back the recent sets go, in windows of weeks. */
  "songs.sets": number;
  "songs.shown": { view: string; count: number };
}

interface PlanTab {
  readonly kept: Partial<KeptState>;
  /** Names where the tab was scrolled to. */
  readonly scrollKey: string;
}

interface Visit {
  readonly pathname: string;
  readonly href: string;
  readonly kept: Partial<KeptState>;
  /** The open plan's tabs seen since it was opened, by address. */
  readonly planTabs: Map<string, PlanTab>;
}

const PLAN_PATH = /^\/services\/[^/]+\/plans\/[^/]+\//u;

const planOf = (pathname: string): string | null =>
  PLAN_PATH.exec(pathname)?.[0] ?? null;

/**
 * The pages behind this one, by their place in the browser's history. It lets a list keep what
 * its URL leaves out (a search can hold a person's name, and URLs reach logs), and lets a link
 * up to that list go back to it instead of opening it afresh. A reload forgets it.
 */
export interface VisitTrail {
  readonly read: <Name extends keyof KeptState>(
    name: Name
  ) => KeptState[Name] | undefined;
  readonly keep: <Name extends keyof KeptState>(
    name: Name,
    value: KeptState[Name]
  ) => void;
  /**
   * How far back the list this page was opened from is, as a negative step for `history.go`.
   * Null when the way here led through any other section, so going up opens the list afresh.
   */
  readonly stepsUpTo: (parentPath: string) => number | null;
  /**
   * Whether the page returns to where it was scrolled: Back or Forward led here, or this is a
   * plan's tab that was already open since the plan was.
   */
  readonly isReturn: () => boolean;
  /** The name a location's scroll position is kept under. */
  readonly scrollKeyOf: (
    location: Pick<ParsedLocation, "href" | "state">
  ) => string;
}

const trimSlash = (pathname: string) =>
  pathname.length > 1 && pathname.endsWith("/")
    ? pathname.slice(0, -1)
    : pathname;

const createVisitTrail = (history: RouterHistory): VisitTrail => {
  const visits = new Map<number, Visit>();
  // Read from the history itself, which moves before the page it moves to renders.
  const currentIndex = () => history.location.state.__TSR_index;
  // Switching a plan's tab makes a new location, which scrolls to where the tab was left.
  const scrollKeys = new Map<string, string>();
  const scrollKeyOf = ({
    href,
    state,
  }: Pick<ParsedLocation, "href" | "state">) => {
    const key = state.__TSR_key ?? href;
    return scrollKeys.get(key) ?? key;
  };

  let returned = false;
  /** Notes the page the history is at, and whether it is a plan's tab that was open before. */
  const arrive = (): Visit => {
    const index = currentIndex();
    const { href, state } = history.location;
    const pathname = trimSlash(history.location.pathname);
    const plan = planOf(pathname);
    const known = visits.get(index);
    // Tabs take each other's place in the history; other links to them come after.
    const planTabs =
      [known, visits.get(index - 1)].find(
        (visit) =>
          plan !== null &&
          visit !== undefined &&
          planOf(visit.pathname) === plan
      )?.planTabs ?? new Map<string, PlanTab>();
    const earlier = known?.href === href ? undefined : planTabs.get(href);
    if (earlier !== undefined) {
      returned = true;
      scrollKeys.set(state.__TSR_key ?? href, earlier.scrollKey);
    }
    const kept =
      known?.pathname === pathname ? known.kept : (earlier?.kept ?? {});
    const visit: Visit = { pathname, href, kept, planTabs };
    visits.set(index, visit);
    if (plan !== null) {
      planTabs.set(href, { kept, scrollKey: scrollKeyOf(history.location) });
    }
    return visit;
  };
  const currentVisit = (): Visit => {
    const known = visits.get(currentIndex());
    return known?.href === history.location.href ? known : arrive();
  };

  arrive();
  history.subscribe(({ action }) => {
    returned = action.type !== "PUSH" && action.type !== "REPLACE";
    if (action.type === "PUSH") {
      // A push drops the pages that were ahead, along with what they kept.
      const index = currentIndex();
      for (const known of visits.keys()) {
        if (known >= index) {
          visits.delete(known);
        }
      }
    }
    arrive();
  });

  return {
    read: (name) => currentVisit().kept[name],
    keep: (name, value) => {
      currentVisit().kept[name] = value;
    },
    stepsUpTo: (parentPath) => {
      const index = currentIndex();
      const [, section = ""] = currentVisit().pathname.split("/");
      for (let step = 1; step <= index; step += 1) {
        const visit = visits.get(index - step);
        if (visit?.pathname === parentPath) {
          return -step;
        }
        if (visit?.pathname.startsWith(`/${section}/`) !== true) {
          return null;
        }
      }
      return null;
    },
    isReturn: () => returned,
    scrollKeyOf,
  };
};

const trails = new WeakMap<RouterHistory, VisitTrail>();

/** The trail of the router's history, followed from the first page that asks for it. */
export const visitTrailOf = (history: RouterHistory): VisitTrail => {
  const known = trails.get(history);
  if (known !== undefined) {
    return known;
  }
  const trail = createVisitTrail(history);
  trails.set(history, trail);
  return trail;
};

import type { RouterHistory } from "@tanstack/react-router";

import type { PeopleDashboardScope } from "@/lib/people-dashboard";

/** What lists keep for a return to them; each page's names start with its section. */
export interface KeptState {
  /** The calendar's month, `YYYY-MM`. */
  "mySchedule.month": string;
  "services.search": string;
  /** Whether the search has been taken to past services too. */
  "services.past": boolean;
  "services.windows": { anchor: Date; future: number; history: number };
  "people.search": string;
  "people.sort": "name" | "lastServed" | "tiredness";
  "people.loadedMore": { scope: PeopleDashboardScope; count: number };
  "people.day": number | null;
  "songs.search": string;
  /** How far back the rotation goes, in pages of services. */
  "songs.rotation": number;
  /** How far back the recent sets go, in windows of weeks. */
  "songs.sets": number;
  "songs.shown": { view: string; count: number };
}

interface Visit {
  readonly pathname: string;
  readonly kept: Partial<KeptState>;
}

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
  /** Whether Back or Forward led here, so the page returns to where it was scrolled. */
  readonly isReturn: () => boolean;
}

const trimSlash = (pathname: string) =>
  pathname.length > 1 && pathname.endsWith("/")
    ? pathname.slice(0, -1)
    : pathname;

const createVisitTrail = (history: RouterHistory): VisitTrail => {
  const visits = new Map<number, Visit>();
  // Read from the history itself, which moves before the page it moves to renders.
  const currentIndex = () => history.location.state.__TSR_index;
  const currentVisit = (): Visit => {
    const index = currentIndex();
    const pathname = trimSlash(history.location.pathname);
    const known = visits.get(index);
    if (known?.pathname === pathname) {
      return known;
    }
    const visit: Visit = { pathname, kept: {} };
    visits.set(index, visit);
    return visit;
  };

  let returned = false;
  currentVisit();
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
    currentVisit();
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

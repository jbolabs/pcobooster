/** How often each song comes around at one service type: songs against the services they were in. */
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { splitSets } from "@pcobooster/planning-center-models/recent-sets";
import type {
  DatedPlan,
  SplitSets,
} from "@pcobooster/planning-center-models/recent-sets";
import { sparesOf } from "@pcobooster/planning-center-models/spare-items";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

/** One service and its run sheet. */
export interface RotationService {
  readonly sortDate: Date;
  readonly items: readonly PlanItem[];
}

export interface RotationRow {
  readonly songId: string;
  readonly title: string;
  /** The arrangement of the next service that has it, else its last one's, and that key. */
  readonly arrangementId: string | null;
  readonly keyId: string | null;
  /** Services already held that had the song, however many times each. */
  readonly playedCount: number;
  readonly lastPlayed: Date | null;
  readonly nextPlanned: Date | null;
  /** Its keys at each service, in service order: null without the song, empty without a key. */
  readonly cells: readonly (readonly string[] | null)[];
}

interface SongUse {
  readonly title: string;
  readonly arrangementId: string | null;
  readonly keyId: string | null;
  readonly keys: readonly string[];
}

/** A held service sang none of the songs it set aside; one to come still might. */
const songUses = (
  items: readonly PlanItem[],
  isHeld: boolean
): Map<string, SongUse> => {
  const uses = new Map<string, SongUse>();
  const warmUpId = warmUpIdOf(items);
  const spares = sparesOf(items);
  for (const { id, song, arrangement, key } of items) {
    if (song !== null && id !== warmUpId && !(isHeld && spares.has(id))) {
      const known = uses.get(song.id);
      const label = keyLabelOf(key);
      const keys = known?.keys ?? [];
      const chosen =
        known === undefined || known.arrangementId === null
          ? { arrangementId: arrangement?.id ?? null, keyId: key?.id ?? null }
          : { arrangementId: known.arrangementId, keyId: known.keyId };
      uses.set(song.id, {
        title: song.title,
        ...chosen,
        keys: label === null || keys.includes(label) ? keys : [...keys, label],
      });
    }
  }
  return uses;
};

/**
 * One row per song, most played first, then most recently played. The first `upcomingCount`
 * services are still ahead, soonest first; the rest were held, latest first.
 */
export const buildSongRotation = (
  services: readonly RotationService[],
  upcomingCount: number
): RotationRow[] => {
  const usesByService = services.map(({ items }, index) =>
    songUses(items, index >= upcomingCount)
  );
  const songIds = new Set(usesByService.flatMap((uses) => [...uses.keys()]));
  return [...songIds]
    .map((songId): RotationRow => {
      const uses = usesByService.map((service) => service.get(songId));
      const nearest = uses.find((use) => use !== undefined);
      const dates = services.flatMap(({ sortDate }, index) =>
        uses[index] === undefined
          ? []
          : [{ sortDate, isPlayed: index >= upcomingCount }]
      );
      const played = dates.filter(({ isPlayed }) => isPlayed);
      return {
        songId,
        title: nearest?.title ?? "",
        arrangementId: nearest?.arrangementId ?? null,
        keyId: nearest?.keyId ?? null,
        playedCount: played.length,
        lastPlayed: played[0]?.sortDate ?? null,
        nextPlanned: dates.find(({ isPlayed }) => !isPlayed)?.sortDate ?? null,
        cells: uses.map((use) => use?.keys ?? null),
      };
    })
    .toSorted(
      (a, b) =>
        b.playedCount - a.playedCount ||
        (b.lastPlayed?.getTime() ?? 0) - (a.lastPlayed?.getTime() ?? 0) ||
        a.title.localeCompare(b.title)
    );
};

/** The nearest dates on each side of today, for a list with no room for every service. */
export const nearestDates = (
  { lastPlayed, nextPlanned }: RotationRow,
  timeZone: string
): string =>
  [
    { label: "Last", date: lastPlayed },
    { label: "Next", date: nextPlanned },
  ]
    .flatMap(({ label, date }) =>
      date === null
        ? []
        : [`${label} ${formatCalendarDateLabel(date, timeZone, "monthDay")}`]
    )
    .join(" · ");

/** A page is about eight weeks: two 30-day windows of plans, two weeks ahead always included. */
export const ROTATION_WINDOWS_PER_PAGE = 2;
/** Each service is one read, so a church with services most days gets fewer weeks a page. */
const SERVICES_PER_PAGE = 12;

/** The windows a page reads: the one ahead, then its own and every earlier page's. */
const windowCount = (pageIndex: number) =>
  1 + (pageIndex + 1) * ROTATION_WINDOWS_PER_PAGE;

/**
 * Each page's services, nearest to today first, later pages holding the earlier ones too. `windows` are
 * the plans of each `setWindows` window, undefined until read.
 */
export const rotationPages = (
  windows: readonly (readonly Plan[] | undefined)[],
  pages: number,
  todayKey: string,
  timeZone: string
): SplitSets[] =>
  Array.from({ length: pages }, (_, index) => {
    const { upcoming, past } = splitSets(
      windows.slice(0, windowCount(index)).flatMap((plans) => plans ?? []),
      todayKey,
      timeZone
    );
    return {
      upcoming,
      past: past.slice(0, (index + 1) * SERVICES_PER_PAGE),
    };
  });

/** One plan's run sheet read: its items once they are here, and whether it is still on its way. */
export interface RunSheetRead {
  readonly items: readonly PlanItem[] | undefined;
  readonly isSettled: boolean;
}

export interface SongRotation {
  /** The first `upcomingCount` are still ahead, soonest first; the rest were held, latest first. */
  readonly services: readonly DatedPlan[];
  readonly upcomingCount: number;
  readonly rows: readonly RotationRow[];
}

/**
 * The rotation over the longest page that is all read, or null before the first is. A page
 * joins whole, so counts are never of half a page and rows move once.
 */
export const rotationOfPages = (
  pages: readonly SplitSets[],
  settledWindows: readonly boolean[],
  runSheets: ReadonlyMap<string, RunSheetRead>
): SongRotation | null => {
  const page = pages.findLast(
    ({ upcoming, past }, index) =>
      settledWindows.slice(0, windowCount(index)).every(Boolean) &&
      [...upcoming, ...past].every(
        ({ id }) => runSheets.get(id)?.isSettled === true
      )
  );
  if (page === undefined) {
    return null;
  }
  // A service whose songs didn't load is left out: a blank would read as not played.
  const isRead = ({ id }: DatedPlan) => runSheets.get(id)?.items !== undefined;
  const upcoming = page.upcoming.filter(isRead);
  const services = [...upcoming, ...page.past.filter(isRead)];
  return {
    services,
    upcomingCount: upcoming.length,
    rows: buildSongRotation(
      services.map(({ id, sortDate }) => ({
        sortDate,
        items: runSheets.get(id)?.items ?? [],
      })),
      upcoming.length
    ),
  };
};

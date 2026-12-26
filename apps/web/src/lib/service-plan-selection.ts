import { addCalendarDaysToDayKey } from "@pcobooster/planning-center-models/calendar";
import { Option, Schema } from "effect";

export interface ServicePlanTableSelectorProps {
  selectedServiceTypeId: string | null;
  selectedPlanId: string | null;
  /** True while the selected plan's route is loading. */
  isNavigating?: boolean;
  onSelect: (selection: { serviceTypeId: string; planId: string }) => void;
}

export const SERVICE_TYPE_FILTER_STORAGE_KEY =
  "schedule:selected-service-type-ids";

const decodeServiceTypeIds = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.mutable(Schema.Array(Schema.String)))
);
export const readStoredServiceTypeIds = (
  raw: string | null
): string[] | null => {
  if (raw === null) {
    return null;
  }
  return Option.getOrNull(decodeServiceTypeIds(raw));
};

/** The service type to open when none is named: the open plan's, else the first one shown. */
export const defaultServiceTypeId = (
  serviceTypes: readonly { id: string }[],
  shownIds: readonly string[] | null,
  openPlanServiceTypeId?: string
): string | undefined => {
  const known = new Set(serviceTypes.map(({ id }) => id));
  const preferred = [openPlanServiceTypeId ?? "", ...(shownIds ?? [])];
  return preferred.find((id) => known.has(id)) ?? serviceTypes[0]?.id;
};

/** Start with 30 days, then extend either side in disjoint two-week windows. */
export const servicePlanWindows = (
  todayKey: string,
  history: number,
  future: number
): { startDay: string; days: "14" | "30" }[] =>
  Array.from({ length: history + future }, (_, index) => {
    const windowIndex = index - history;
    const offset =
      windowIndex <= 0 ? windowIndex * 14 : 30 + (windowIndex - 1) * 14;
    return {
      startDay: addCalendarDaysToDayKey(todayKey, offset),
      days: windowIndex === 0 ? "30" : "14",
    };
  });

/** How many windows ahead a search or a gap is followed, about 12 weeks; the button goes further. */
const FOLLOWED_WINDOWS_AHEAD = 5;

/**
 * Whether reaching the end of the list loads more by itself. A window with no plans ends the
 * list, unless the person serves later: a volunteer sees only their own plans, which can be
 * weeks apart.
 */
export const loadsMoreAtEnd = ({
  windowsAhead,
  searching,
  lastWindowHasPlans,
  servesLater,
}: {
  windowsAhead: number;
  searching: boolean;
  lastWindowHasPlans: boolean;
  servesLater: boolean;
}): boolean =>
  lastWindowHasPlans && !searching
    ? true
    : (lastWindowHasPlans || servesLater) &&
      windowsAhead < FOLLOWED_WINDOWS_AHEAD;

/** The last day the given windows cover. */
export const lastDayOfWindows = (
  windows: readonly { startDay: string; days: "14" | "30" }[]
): string | null => {
  const last = windows.at(-1);
  return last === undefined
    ? null
    : addCalendarDaysToDayKey(last.startDay, Number(last.days) - 1);
};

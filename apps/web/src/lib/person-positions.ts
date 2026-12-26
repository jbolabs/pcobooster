import type { PlanControls } from "@pcobooster/planning-center-models/access";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";

/** How often someone serves, for their row: "Every other week", "Weeks 1 and 3". */
export const preferenceLabel = (
  preference: string | null,
  weeks: readonly number[]
): string => {
  if (preference !== "Choose Weeks") {
    return preference ?? "Any time";
  }
  if (weeks.length === 0) {
    return "Chosen weeks";
  }
  const [first, ...rest] = weeks.toSorted((a, b) => a - b);
  const last = rest.pop();
  return last === undefined
    ? `Week ${first}`
    : `Weeks ${[first, ...rest].join(", ")} and ${last}`;
};

/** The positions someone doesn't have yet, on the teams this account may change. */
export const positionsToGive = (
  groups: readonly TeamPositionGroup[],
  {
    heldIds,
    canScheduleTeam,
    search,
  }: {
    heldIds: ReadonlySet<string>;
    canScheduleTeam: PlanControls["canScheduleTeam"];
    search: string;
  }
): TeamPositionGroup[] =>
  groups.flatMap((group) => {
    if (!canScheduleTeam(group.teamId)) {
      return [];
    }
    const positions = group.positions.filter(
      ({ id, name }) =>
        !heldIds.has(id) &&
        (matchesSearchText(search, name) ||
          matchesSearchText(search, group.teamName))
    );
    return positions.length === 0 ? [] : [{ ...group, positions }];
  });

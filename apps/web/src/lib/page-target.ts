export interface PlanTarget {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly seriesId: string | null;
}

/** A page worth loading before it is opened. */
export type PageTarget =
  | ({ readonly page: "plan" } & PlanTarget)
  | { readonly page: "song"; readonly songId: string }
  | { readonly page: "person"; readonly personId: string };

export const pageKey = (target: PageTarget): string => {
  if (target.page === "plan") {
    return `plan:${target.serviceTypeId}:${target.planId}`;
  }
  return target.page === "song"
    ? `song:${target.songId}`
    : `person:${target.personId}`;
};

/**
 * The highlighted page, to load early. The first row is highlighted without anyone choosing it,
 * so it counts only as a search's best match, and never for a person, whose page costs the most
 * Planning Center requests.
 */
export const highlightedPage = (
  entries: readonly { readonly id: string; readonly target?: PageTarget }[],
  active: string,
  searching: boolean
): PageTarget | null => {
  const target = entries.find(({ id }) => id === active)?.target ?? null;
  const unchosen = active === entries[0]?.id;
  return unchosen && (!searching || target?.page === "person") ? null : target;
};

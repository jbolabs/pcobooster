import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useMemo } from "react";

import { useAllPlanFiles } from "@/hooks/use-all-plan-files";
import { songsWithoutFiles } from "@/lib/plan-files";

export interface SongsWithoutFiles {
  /** Ids of the song items; empty until every page of files has been read. */
  readonly itemIds: ReadonlySet<string>;
  readonly status: "checking" | "checked" | "failed";
}

const NONE: ReadonlySet<string> = new Set();

/** Which of an upcoming plan's songs nobody can practice from yet. */
export const useSongsWithoutFiles = ({
  serviceTypeId,
  planId,
  items,
  upcoming,
}: {
  serviceTypeId: string;
  planId: string;
  items: readonly PlanItem[] | undefined;
  upcoming: boolean;
}): SongsWithoutFiles => {
  const wanted =
    upcoming && items?.some((item) => item.itemType === "song") === true;
  const { files, loading, current, failure } = useAllPlanFiles(
    serviceTypeId,
    planId,
    wanted
  );
  const known = wanted && !loading && current && failure === null;
  const itemIds = useMemo(
    () => (known ? songsWithoutFiles(items, files) : NONE),
    [known, items, files]
  );
  if (!wanted || known) {
    return { itemIds, status: "checked" };
  }
  return { itemIds, status: failure === null ? "checking" : "failed" };
};

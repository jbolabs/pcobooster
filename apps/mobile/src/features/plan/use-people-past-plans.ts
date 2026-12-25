import type { PeoplePastPlans } from "@pcobooster/client/people-past-plans";
import { useQueryClient } from "@tanstack/react-query";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { peoplePastPlansQuery } from "./people-past-plans";

const NOBODY: PeoplePastPlans = new Map();

/** For people who may schedule, since it is about others. */
export const usePeoplePastPlans = (personIds: readonly string[]) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const ids = [...new Set(personIds)].toSorted();
  const { data, isError } = useVisibleQuery({
    ...peoplePastPlansQuery(context, cache, ids),
    enabled: ids.length > 0,
  });
  return {
    plans: data ?? NOBODY,
    /** Whether everyone's past is read, or can't be. */
    isSettled: ids.length === 0 || data !== undefined || isError,
  };
};

import { callForQuery } from "@pcobooster/client/query";
import type { MyPastYearPage } from "@pcobooster/contracts/http/people-schemas";
import { useQuery } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Past plans hardly change, and nobody waits on the notes made from them. */
const STALE_MS = 10 * 60 * 1000;

/** Reads every page, or fails: a part of the year would call a song new that isn't. */
const readPastYear = async (
  context: QueryFunctionContext,
  offset = 0
): Promise<MyPastYearPage["entries"]> => {
  const page = await callForQuery(context, productClient, (api) =>
    api.people.myPastYear({ query: { offset } })
  );
  return page.nextOffset === null
    ? page.entries
    : [...page.entries, ...(await readPastYear(context, page.nextOffset))];
};

/** The plans the signed-in person was on in the past year, and the ones ahead. */
export const useMyPastYear = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.myPastYear(),
    queryFn: async (context) => await readPastYear(context),
    staleTime: STALE_MS,
    enabled,
  });

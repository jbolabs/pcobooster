import { callForQuery } from "@pcobooster/client/query";
import { queryOptions, useQuery } from "@tanstack/react-query";

import { useUnblockingIds } from "@/hooks/use-unblock-with-undo";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

export const personBlockoutsQueryOptions = (personId: string) =>
  queryOptions({
    queryKey: queryKeys.blockouts(personId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.people.blockouts({ params: { personId } })
      ),
    staleTime: 5 * 60 * 1000,
  });

/** A person's current and future blockouts, repeating ones as each of their dates. */
export const usePersonBlockouts = (personId: string) => {
  const unblocking = useUnblockingIds();
  return useQuery({
    ...personBlockoutsQueryOptions(personId),
    select: (blockouts) => blockouts.filter(({ id }) => !unblocking.has(id)),
  });
};

export type PersonBlockoutsQuery = ReturnType<typeof usePersonBlockouts>;

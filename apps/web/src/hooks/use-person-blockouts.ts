import { callForQuery } from "@pcobooster/client/query";
import { useQuery } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** A person's current and future blockouts, repeating ones as each of their dates. */
export const usePersonBlockouts = (personId: string) =>
  useQuery({
    queryKey: queryKeys.blockouts(personId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.people.blockouts({ params: { personId } })
      ),
    staleTime: 5 * 60 * 1000,
  });

export type PersonBlockoutsQuery = ReturnType<typeof usePersonBlockouts>;

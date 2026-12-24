import { callForQuery } from "@pcobooster/client/query";
import { useQuery } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Churches rarely change their note categories. */
const CATEGORIES_STALE_TIME_MS = 60 * 60 * 1000;

/** The categories a service type's item notes go under, in the church's order. */
export const useNoteCategories = (serviceTypeId: string) =>
  useQuery({
    queryKey: queryKeys.noteCategories(serviceTypeId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.planItems.noteCategories({ params: { serviceTypeId } })
      ),
    staleTime: CATEGORIES_STALE_TIME_MS,
  });

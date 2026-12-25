import { callForQuery } from "@pcobooster/client/query";
import { useQuery } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Churches rarely change their teams' positions. */
const POSITIONS_STALE_TIME_MS = 10 * 60 * 1000;

/** Every team's positions at a service type, on a plan or not. */
export const useServiceTypePositions = (
  serviceTypeId: string,
  isWanted: boolean
) =>
  useQuery({
    queryKey: queryKeys.serviceTypePositions(serviceTypeId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.catalog.positions({ params: { serviceTypeId } })
      ),
    staleTime: POSITIONS_STALE_TIME_MS,
    enabled: isWanted,
  });

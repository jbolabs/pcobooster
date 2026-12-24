import { callForQuery } from "@pcobooster/client/query";
import { useQuery } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** A team's positions with the people assigned to each. */
export const useTeamPositionPeople = (teamId: string) =>
  useQuery({
    queryKey: queryKeys.teamPositionPeople(teamId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.people.teamPositions({ params: { teamId } })
      ),
    staleTime: 5 * 60 * 1000,
  });

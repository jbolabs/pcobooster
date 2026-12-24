import { callForQuery } from "@pcobooster/client/query";
import { queryOptions, useQuery } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

export const teamPositionPeopleQueryOptions = (teamId: string) =>
  queryOptions({
    queryKey: queryKeys.teamPositionPeople(teamId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.people.teamPositions({ params: { teamId } })
      ),
    staleTime: 5 * 60 * 1000,
  });

/** A team's positions with the people assigned to each. */
export const useTeamPositionPeople = (teamId: string) =>
  useQuery(teamPositionPeopleQueryOptions(teamId));

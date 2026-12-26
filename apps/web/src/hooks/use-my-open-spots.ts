import { callForQuery } from "@pcobooster/client/query";
import type {
  MySignup,
  OpenSpot,
} from "@pcobooster/contracts/http/my-schedule";
import { useQueries, useQuery } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** An open spot with the signup sheet it is on. */
export interface SignupSpot extends OpenSpot {
  readonly signup: MySignup;
}

const STALE_MS = 60 * 1000;

const readSignups = async (
  context: QueryFunctionContext,
  offset = 0
): Promise<MySignup[]> => {
  const page = await callForQuery(context, productClient, (api) =>
    api.mySchedule.signups({ query: { offset } })
  );
  return page.nextOffset === null
    ? page.signups
    : [...page.signups, ...(await readSignups(context, page.nextOffset))];
};

const readOpenSpots = async (
  context: QueryFunctionContext,
  signupId: string,
  offset = 0
): Promise<OpenSpot[]> => {
  const page = await callForQuery(context, productClient, (api) =>
    api.mySchedule.openSpots({ params: { signupId }, query: { offset } })
  );
  return page.nextOffset === null
    ? page.spots
    : [
        ...page.spots,
        ...(await readOpenSpots(context, signupId, page.nextOffset)),
      ];
};

/** Every spot the signed-in person may put themselves on, soonest first. */
export const useMyOpenSpots = () => {
  const signupsQuery = useQuery({
    queryKey: queryKeys.mySignups(),
    queryFn: async (context) => await readSignups(context),
    staleTime: STALE_MS,
  });
  const signups = signupsQuery.data ?? [];
  const spotQueries = useQueries({
    queries: signups.map(({ id }) => ({
      queryKey: queryKeys.openSpots(id),
      queryFn: async (context: QueryFunctionContext) =>
        await readOpenSpots(context, id),
      staleTime: STALE_MS,
    })),
  });
  const spots = spotQueries
    .flatMap(({ data = [] }, index): SignupSpot[] => {
      const signup = signups[index];
      return signup === undefined
        ? []
        : data.map((spot) => ({ ...spot, signup }));
    })
    .toSorted(
      (left, right) => left.sortDate.getTime() - right.sortDate.getTime()
    );
  return {
    spots,
    /** The read to report and retry: the first that failed, if any did. */
    query: spotQueries.find(({ error }) => error !== null) ?? signupsQuery,
  };
};

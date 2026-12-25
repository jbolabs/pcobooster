import type { ProductClient } from "@pcobooster/client/product-client";
import { callForQuery } from "@pcobooster/client/query";
import type { BlockedTimesBatch } from "@pcobooster/contracts/http/people-schemas";
import type { QueryFunctionContext } from "@tanstack/query-core";

export interface BlockedTimesWindow {
  readonly from: string;
  readonly to: string;
}

/**
 * When one batch of people is blocked out in the window. Follows `deferredPersonIds` until
 * everyone is read; every call finishes someone.
 */
export const fetchBlockedTimes = async (
  context: QueryFunctionContext,
  client: Pick<ProductClient, "run">,
  personIds: readonly string[],
  window: BlockedTimesWindow
): Promise<BlockedTimesBatch["people"]> => {
  const { people, deferredPersonIds } = await callForQuery(
    context,
    client,
    (api) =>
      api.people.blockedTimes({
        query: { personIds: [...personIds], ...window },
      })
  );
  return deferredPersonIds.length === 0
    ? people
    : [
        ...people,
        ...(await fetchBlockedTimes(
          context,
          client,
          deferredPersonIds,
          window
        )),
      ];
};

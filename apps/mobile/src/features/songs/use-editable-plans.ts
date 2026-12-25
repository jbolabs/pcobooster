import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import {
  buildServicePlanRows,
  orderPlansFromToday,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServiceType } from "@pcobooster/planning-center-models/types";

import { sharedReads, useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useOrgTimeZone } from "../../lib/environment";
import { planReads } from "../plan/reads";

/** The service types whose plans this account can change; none in the demo. */
export const useEditableServiceTypes = (): readonly ServiceType[] => {
  const context = useProductClient();
  const access = useVisibleQuery(planReads.access(context));
  const accounts = useVisibleQuery(sharedReads.accounts(context));
  const types = useVisibleQuery(planReads.serviceTypes(context));
  const snapshot = access.data;
  if (snapshot === undefined || accounts.data?.demo !== false) {
    return [];
  }
  return (types.data ?? []).filter(
    ({ id }) => serviceTypeAbilities(snapshot, id).editPlans
  );
};

/** Every plan from today on across these service types, soonest first. */
export const useUpcomingPlans = (
  serviceTypes: readonly ServiceType[],
  now: Date
) => {
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const lists = useVisibleQueries({
    queries: serviceTypes.map(({ id }) => planReads.plans(context, id)),
    combine: (results) => ({
      plans: results.map(({ data }) => data),
      isPending: results.some(({ isPending }) => isPending),
      error: results.find(({ isError }) => isError)?.error ?? null,
      retry: () => {
        for (const result of results) {
          if (result.isError) {
            void result.refetch();
          }
        }
      },
    }),
  });
  return {
    ...lists,
    plans: orderPlansFromToday(
      buildServicePlanRows(
        serviceTypes,
        (_type, index) => lists.plans[index],
        new Set(serviceTypes.map(({ id }) => id))
      ),
      timeZone,
      now
    ).upcoming,
  };
};

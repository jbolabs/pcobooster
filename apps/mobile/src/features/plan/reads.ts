import { callForQuery } from "@pcobooster/client/query";
import type { SetWindow } from "@pcobooster/planning-center-models/recent-sets";
import { queryOptions } from "@tanstack/react-query";

import type { ProductClientContextValue } from "../../app-shell/queries";

/** Reads need the client and its account scope, not the scheduler. */
export type PlanReadContext = Pick<
  ProductClientContextValue,
  "client" | "scope"
>;

/** A past service's run sheet rarely changes, so it is read again after an hour. */
export const PAST_ITEMS_STALE_MS = 3_600_000;

export interface PlanIds {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly seriesId?: string;
}
export type PlanSegment = "Lineup" | "Plan" | "Times" | "Files";
export const segments: readonly PlanSegment[] = [
  "Plan",
  "Lineup",
  "Files",
  "Times",
];
export const segmentLabels: Record<PlanSegment, string> = {
  Plan: "Order",
  Lineup: "Teams",
  Files: "Files",
  Times: "Times",
};
export const routeSegment = (value?: string): PlanSegment => {
  if (value === "lineup") {
    return "Lineup";
  }
  if (value === "overview" || value === "details") {
    return "Times";
  }
  return (
    segments.find(
      (segment) => segmentLabels[segment].toLowerCase() === value
    ) ?? "Plan"
  );
};
export const planHref = (
  { serviceTypeId, planId }: PlanIds,
  segment: PlanSegment
): string =>
  `/services/${serviceTypeId}/plans/${planId}${segment === "Plan" ? "" : `/${segmentLabels[segment].toLowerCase()}`}`;

export const briefHref = (ids: PlanIds): string =>
  `${planHref(ids, "Plan")}/brief`;

export const assignHref = (
  ids: PlanIds,
  teamId?: string,
  positionId?: string
): string => {
  const query = new URLSearchParams();
  if (teamId !== undefined) {
    query.set("teamId", teamId);
  }
  if (positionId !== undefined) {
    query.set("positionId", positionId);
  }
  const encoded = query.toString();
  const suffix = encoded === "" ? "" : `?${encoded}`;
  return `${planHref(ids, "Plan")}/assign${suffix}`;
};

export const planReads = {
  access: ({ client, scope }: PlanReadContext) =>
    queryOptions({
      queryKey: [scope, "access.me"],
      queryFn: async (context) =>
        await callForQuery(context, client, (api) => api.access.me()),
    }),
  plan: ({ client, scope }: PlanReadContext, ids: PlanIds) =>
    queryOptions({
      queryKey: [scope, "catalog.plan", ids.serviceTypeId, ids.planId],
      queryFn: async (context) => {
        const input = ids;
        return await callForQuery(context, client, (api) =>
          api.catalog.plan({ params: input })
        );
      },
      staleTime: 60_000,
    }),
  groups: ({ client, scope }: PlanReadContext, ids: PlanIds) =>
    queryOptions({
      queryKey: [
        scope,
        "catalog.teamPositions",
        ids.serviceTypeId,
        ids.planId,
        ids.seriesId,
      ],
      queryFn: async (context) => {
        const input = ids;
        return await callForQuery(context, client, (api) =>
          api.catalog.teamPositions({
            params: input,
            query: input,
          })
        );
      },
      staleTime: 60_000,
    }),
  /** Every team's positions at a service type, on a plan or not. Churches rarely change them. */
  positions: ({ client, scope }: PlanReadContext, serviceTypeId: string) =>
    queryOptions({
      queryKey: [scope, "catalog.positions", serviceTypeId],
      queryFn: async (context) =>
        await callForQuery(context, client, (api) =>
          api.catalog.positions({ params: { serviceTypeId } })
        ),
      staleTime: 600_000,
    }),
  items: ({ client, scope }: PlanReadContext, ids: PlanIds) =>
    queryOptions({
      queryKey: [scope, "planItems.list", ids.serviceTypeId, ids.planId],
      queryFn: async (context) => {
        const input = ids;
        return await callForQuery(context, client, (api) =>
          api.planItems.list({ params: input })
        );
      },
      staleTime: 60_000,
    }),
  times: ({ client, scope }: PlanReadContext, ids: PlanIds) =>
    queryOptions({
      queryKey: [scope, "planTimes.list", ids.serviceTypeId, ids.planId],
      queryFn: async (context) => {
        const input = ids;
        return await callForQuery(context, client, (api) =>
          api.planTimes.list({ params: input })
        );
      },
      staleTime: 60_000,
    }),
  /** What leaders wrote on the plan itself, such as where to park. */
  notes: ({ client, scope }: PlanReadContext, ids: PlanIds) =>
    queryOptions({
      queryKey: [scope, "catalog.planNotes", ids.serviceTypeId, ids.planId],
      queryFn: async (context) =>
        await callForQuery(context, client, (api) =>
          api.catalog.planNotes({
            params: { serviceTypeId: ids.serviceTypeId, planId: ids.planId },
          })
        ),
      staleTime: 60_000,
    }),
  serviceTypes: ({ client, scope }: PlanReadContext) =>
    queryOptions({
      queryKey: [scope, "catalog.serviceTypes"],
      queryFn: async (context) =>
        await callForQuery(context, client, (api) =>
          api.catalog.serviceTypes()
        ),
      staleTime: 600_000,
    }),
  /** One service type's plans over a stretch of days. */
  window: (
    { client, scope }: PlanReadContext,
    serviceTypeId: string,
    { startDay, days }: SetWindow
  ) =>
    queryOptions({
      queryKey: [scope, "catalog.planWindow", serviceTypeId, startDay, days],
      queryFn: async (context) =>
        await callForQuery(context, client, (api) =>
          api.catalog.planWindow({
            params: { serviceTypeId },
            query: { startDay, days },
          })
        ),
      staleTime: 600_000,
    }),
  plans: ({ client, scope }: PlanReadContext, serviceTypeId: string) =>
    queryOptions({
      queryKey: [scope, "catalog.plans", serviceTypeId],
      queryFn: async (context) => {
        const input = { serviceTypeId };
        return await callForQuery(context, client, (api) =>
          api.catalog.plans({ params: input })
        );
      },
      staleTime: 60_000,
    }),
};

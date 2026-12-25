import { callForQuery } from "@pcobooster/client/query";
import type { AccessSnapshot } from "@pcobooster/contracts/http/access";
import {
  ALL_PLAN_CONTROLS,
  ALL_SECTIONS,
  deriveFeatureAccess,
  planControls,
  sectionAccess,
  serviceTypeAbilities,
} from "@pcobooster/planning-center-models/access";
import type {
  FeatureAccess,
  PlanControls,
  SectionAccess,
  ServiceTypeAbilities,
} from "@pcobooster/planning-center-models/access";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { useAccountsQuery } from "@/hooks/use-account-panel";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { featuresQueryOptions } from "@/lib/features";
import { visibleFeatureAccess } from "@/lib/planning-center-access";
import {
  readCachedPlanningCenterAccess,
  writeCachedPlanningCenterAccess,
} from "@/lib/planning-center-access-cache";
import { useHydrateQueryFromCache } from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

const ACCESS_STALE_TIME_MS = 10 * 60 * 1000;

/**
 * Keyed by the selected account, so after a switch the previous account's permissions never
 * stand in for the new one's while they load. Saved per account, so a reload within the stale
 * time reuses the snapshot instead of spending Planning Center requests on it.
 */
const usePlanningCenterAccessQuery = () => {
  const { data: accounts } = useAccountsQuery();
  const accountId = accounts?.selectedAccountId ?? null;
  const queryKey = queryKeys.planningCenterAccess(accountId);
  const readSaved = useCallback(
    () =>
      accounts === undefined
        ? undefined
        : readCachedPlanningCenterAccess(accountId),
    [accountId, accounts]
  );
  useHydrateQueryFromCache(queryKey, readSaved);
  return useQuery<AccessSnapshot>({
    queryKey,
    queryFn: async (context) => {
      const snapshot = await callForQuery(context, productClient, (api) =>
        api.access.me()
      );
      writeCachedPlanningCenterAccess(accountId, snapshot);
      return snapshot;
    },
    enabled: accounts !== undefined,
    staleTime: ACCESS_STALE_TIME_MS,
  });
};

export interface PlanningCenterAccessState {
  /** Null until Planning Center answers, or when it couldn't be read. */
  readonly snapshot: AccessSnapshot | null;
  /** Whether the permissions are loading, known, or couldn't be read. */
  readonly status: "loading" | "ready" | "error";
  /** Features this deployment shows, with what this person can do in each. */
  readonly features: readonly FeatureAccess[];
  /** The selected account, for remembering what it has seen; null in the demo. */
  readonly accountId: string | null;
  readonly demo: boolean;
}

/** The signed-in person's Planning Center access, per feature this deployment shows. */
export const usePlanningCenterAccess = (): PlanningCenterAccessState => {
  const { data: snapshot, isError } = usePlanningCenterAccessQuery();
  const { data: accounts } = useAccountsQuery();
  const { data: enabledFeatures } = useQuery(featuresQueryOptions);

  const features = useMemo(
    () =>
      snapshot === undefined
        ? []
        : visibleFeatureAccess(deriveFeatureAccess(snapshot), enabledFeatures),
    [snapshot, enabledFeatures]
  );

  const demo = accounts?.demo === true;
  let status: PlanningCenterAccessState["status"] = "loading";
  if (snapshot !== undefined) {
    status = "ready";
  } else if (isError) {
    status = "error";
  }
  return {
    snapshot: snapshot ?? null,
    status,
    features,
    accountId: demo ? null : (accounts?.selectedAccountId ?? null),
    demo,
  };
};

/** What the person can change in one service type; null until access is known. */
export const useServiceTypeAbilities = (
  serviceTypeId: string | null
): ServiceTypeAbilities | null => {
  const { data: snapshot } = usePlanningCenterAccessQuery();
  if (snapshot === undefined || serviceTypeId === null) {
    return null;
  }
  return serviceTypeAbilities(snapshot, serviceTypeId);
};

/** Whether the person leads any team; false until that is known. */
export const useLeadsTeams = (): boolean => {
  const { data: snapshot } = usePlanningCenterAccessQuery();
  return (
    snapshot?.services.status === "granted" &&
    (snapshot.services.ledTeamIds?.length ?? 0) > 0
  );
};

/** The service types whose plans the person can edit; empty in the read-only demo. */
export const useEditableServiceTypes = (
  serviceTypes: readonly ServiceType[]
): ServiceType[] => {
  const { snapshot, demo } = usePlanningCenterAccess();
  if (snapshot === null || demo) {
    return [];
  }
  return serviceTypes.filter(
    ({ id }) => serviceTypeAbilities(snapshot, id).editPlans
  );
};

/** Whether the person can edit one service type's plans; never in the read-only demo. */
export const useCanEditPlans = (serviceTypeId: string): boolean => {
  const { snapshot, demo } = usePlanningCenterAccess();
  return (
    snapshot !== null &&
    !demo &&
    serviceTypeAbilities(snapshot, serviceTypeId).editPlans
  );
};

/**
 * Which controls a plan shows. All of them until access is known, so a failed read never locks
 * an editor out, and in the read-only demo, which shows what the product can do.
 */
export const usePlanControls = (serviceTypeId: string | null): PlanControls => {
  const { data: snapshot } = usePlanningCenterAccessQuery();
  const { data: accounts } = useAccountsQuery();
  const demo = accounts?.demo === true;
  return useMemo(
    () =>
      snapshot === undefined || serviceTypeId === null || demo
        ? ALL_PLAN_CONTROLS
        : planControls(snapshot, serviceTypeId),
    [demo, serviceTypeId, snapshot]
  );
};

/**
 * The sections the app offers: turned on, and open to this person in Planning Center. Links to
 * People and Songs ask this, so nobody is sent to a page that only refuses them. Both show until
 * access is known, and in the read-only demo.
 */
export const useSectionAccess = (): SectionAccess => {
  const { data: snapshot } = usePlanningCenterAccessQuery();
  const { data: accounts } = useAccountsQuery();
  const peopleOn = useFeatureEnabled("people");
  const songsOn = useFeatureEnabled("chordCharts");
  const { people, songs } =
    snapshot === undefined || accounts?.demo === true
      ? ALL_SECTIONS
      : sectionAccess(snapshot);
  return { people: peopleOn && people, songs: songsOn && songs };
};

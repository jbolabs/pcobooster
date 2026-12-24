import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import { playHaptic } from "../../design/haptics";
import { useToasts } from "../../lib/toasts";
import type { PlanIds } from "./reads";
import { sharedPlanWriter } from "./writes";
import type { PlanWriter } from "./writes";

/** The writer for any plan, for screens that change several. */
export const usePlanWriters = (): ((ids: PlanIds) => PlanWriter) => {
  const { client, scope } = useProductClient();
  const cache = useQueryClient();
  const toasts = useToasts();
  return useCallback(
    (ids) =>
      sharedPlanWriter(
        client,
        cache,
        scope,
        ids,
        (error) => {
          toasts.showError("Couldn't save this change.", {
            detail: failureMessage(error),
          });
        },
        () => {
          playHaptic("success");
        }
      ),
    [cache, client, scope, toasts]
  );
};

export const usePlanWriter = ({
  serviceTypeId,
  planId,
  seriesId,
}: PlanIds): PlanWriter => {
  const writerFor = usePlanWriters();
  return useMemo(
    () => writerFor({ serviceTypeId, planId, seriesId }),
    [planId, seriesId, serviceTypeId, writerFor]
  );
};

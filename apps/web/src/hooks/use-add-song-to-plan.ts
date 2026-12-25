import { failureMessage } from "@pcobooster/client/product-client";
import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import type { SongHistory } from "@pcobooster/contracts/http/songs";
import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
import { insertPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { withPlannedSong } from "@/lib/add-to-plan";
import {
  changePlanItems,
  failedPlanItemsChange,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Long enough to read where it went and go there. */
const OPEN_PLAN_MS = 8000;

/** Adds a song to the end of a plan, in the arrangement and key given, and says where it went. */
export const useAddSongToPlan = ({
  song,
  arrangement,
  chartKey,
}: {
  song: ChordChartSong;
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const timeZone = useOrganizationTimeZone();
  return useMutation({
    mutationFn: async ({ serviceTypeId, planId }: ServicePlanRow) =>
      await productClient.run((api) =>
        api.planItems.create({
          params: { serviceTypeId, planId },
          payload: {
            title: song.title,
            songId: song.id,
            arrangementId: arrangement.id,
            keyId: chartKey?.id,
            length:
              arrangement.length === null
                ? undefined
                : clampPlanItemLength(arrangement.length),
          },
        })
      ),
    onSuccess: (item, plan) => {
      changePlanItems(
        queryClient,
        queryKeys.planItems(plan.serviceTypeId, plan.planId),
        (items) =>
          items === undefined ? undefined : insertPlanItem(items, item)
      );
      queryClient.setQueryData<SongHistory>(
        queryKeys.songHistory(song.id),
        (history) =>
          history === undefined
            ? undefined
            : withPlannedSong(history, {
                planId: plan.planId,
                serviceTypeId: plan.serviceTypeId,
                serviceTypeName: plan.serviceTypeName,
                sortDate: plan.sortDate,
                keyName: chartKey?.name ?? null,
                startingKey: chartKey?.startingKey ?? null,
                arrangementName: arrangement.name,
              })
      );
      toast(`Added to ${formatPlanDate(plan.sortDate, timeZone)}`, {
        duration: OPEN_PLAN_MS,
        action: {
          label: "Open plan",
          onClick: () => {
            void navigate({
              to: "/services/$serviceTypeId/plans/$planId/$view",
              params: {
                serviceTypeId: plan.serviceTypeId,
                planId: plan.planId,
                view: "plan",
              },
            });
          },
        },
      });
    },
    onError: (error) => {
      toast.error(failureMessage(error, "Couldn’t add the song."));
    },
    onSettled: (_item, error, { serviceTypeId, planId }) => {
      const added = {
        kind: "item",
        songIds: [song.id],
        filesChanged: true,
      } as const;
      settlePlanItemsQuery(
        queryClient,
        queryKeys.planItems(serviceTypeId, planId),
        error === null ? added : failedPlanItemsChange(error, added)
      );
    },
  });
};

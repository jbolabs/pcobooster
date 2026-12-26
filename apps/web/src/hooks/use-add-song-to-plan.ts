import { failureMessage } from "@pcobooster/client/product-client";
import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import type { SongHistory } from "@pcobooster/contracts/http/songs";
import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { withSongsPlaced } from "@pcobooster/planning-center-models/song-place";
import type {
  KeyOption,
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planServicesOf } from "@/hooks/use-plan-services";
import type { PlanService } from "@/hooks/use-plan-services";
import { withPlannedSong } from "@/lib/add-to-plan";
import { placeAddedSongs, planTimesOf } from "@/lib/place-added-songs";
import {
  changePlanItems,
  failedPlanItemsChange,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Long enough to read where it went and go there. */
const OPEN_PLAN_MS = 8000;

export interface PlanPick {
  readonly plan: ServicePlanRow;
  /** The service chosen, or null before anyone was asked. */
  readonly timeId: string | null;
}

type AddResult =
  | {
      readonly kind: "added";
      readonly item: PlanItem;
      readonly isPlaced: boolean;
    }
  | { readonly kind: "ask"; readonly services: readonly PlanService[] };

/** The plan's services, or none when it can't be read: adding the song then says what's wrong. */
export const servicesToAsk = async (
  queryClient: QueryClient,
  { serviceTypeId, planId }: Pick<ServicePlanRow, "serviceTypeId" | "planId">,
  timeZone: string
) => {
  try {
    const [items, times] = await Promise.all([
      queryClient.query(createPlanItemsQueryOptions(serviceTypeId, planId)),
      planTimesOf(queryClient, serviceTypeId, planId),
    ]);
    return planServicesOf(items, times, timeZone);
  } catch {
    return [];
  }
};

/**
 * Adds a song after those a plan has, in the arrangement and key given, and says where it went.
 * A plan that holds several services in one order answers with them first, to ask which one.
 */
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
    mutationFn: async ({ plan, timeId }: PlanPick): Promise<AddResult> => {
      const { serviceTypeId, planId } = plan;
      if (timeId === null) {
        const services = await servicesToAsk(queryClient, plan, timeZone);
        if (services.length > 0) {
          return { kind: "ask", services };
        }
      }
      const item = await productClient.run((api) =>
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
      );
      return {
        kind: "added",
        item,
        isPlaced: await placeAddedSongs(queryClient, plan, [item], { timeId }),
      };
    },
    onSuccess: (result, { plan, timeId }) => {
      if (result.kind === "ask") {
        return;
      }
      changePlanItems(
        queryClient,
        queryKeys.planItems(plan.serviceTypeId, plan.planId),
        (items) =>
          items === undefined
            ? undefined
            : withSongsPlaced(
                items.filter(({ id }) => id !== result.item.id),
                [result.item],
                {
                  times:
                    queryClient.getQueryData<PlanTime[]>(
                      queryKeys.planTimes(plan.serviceTypeId, plan.planId)
                    ) ?? [],
                  timeId,
                }
              )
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
      if (!result.isPlaced) {
        toast.error(
          `“${song.title}” couldn’t be moved up to the other songs. Look at the end of the plan.`
        );
      }
    },
    onError: (error) => {
      toast.error(failureMessage(error, "Couldn’t add the song."));
    },
    onSettled: (result, error, { plan: { serviceTypeId, planId } }) => {
      if (result?.kind === "ask") {
        return;
      }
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

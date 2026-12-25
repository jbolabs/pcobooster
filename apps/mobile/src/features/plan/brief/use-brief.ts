import {
  briefClockLabel,
  briefOrder,
  briefTeams,
  briefText,
  briefTimes,
} from "@pcobooster/planning-center-models/plan-brief";
import { rehearsalLines } from "@pcobooster/planning-center-models/rehearse-first";
import {
  itemChangeNote,
  removedSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import { useLocalSearchParams } from "expo-router";

import { usePullToRefresh } from "../../../app-shell/connection";
import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery } from "../../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { planHeader } from "../header";
import { planReads } from "../reads";
import { useSeenSongs } from "../use-seen-songs";
import { useSeenTimes } from "../use-seen-times";
import { useRehearseFirst } from "../use-song-newcomers";
import type { Brief } from "./brief-page";

export interface ShareableBrief {
  readonly page: Brief;
  /** The times, songs, and team as plain text. It names people, so it is written only on a press. */
  readonly writeText: () => string;
}

/** The plan's own reads, shared with its tabs, and the brief made from them once all are in. */
export const useBrief = () => {
  const params = useLocalSearchParams<{
    "service-type-id": string;
    "plan-id": string;
  }>();
  const planIds = {
    serviceTypeId: params["service-type-id"],
    planId: params["plan-id"],
  };
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  const plan = useVisibleQuery(planReads.plan(context, planIds));
  const types = useVisibleQuery(planReads.serviceTypes(context));
  const times = useVisibleQuery(planReads.times(context, planIds));
  const items = useVisibleQuery(planReads.items(context, planIds));
  const groups = useVisibleQuery({
    ...planReads.groups(context, {
      ...planIds,
      seriesId: plan.data?.seriesId ?? undefined,
    }),
    // The team read is keyed by the plan's series, so it waits for the plan.
    enabled: plan.data !== undefined && plan.data !== null,
  });
  const notesQuery = useVisibleQuery(planReads.notes(context, planIds));
  /** Undefined while they load, null when they can't be read. */
  const notes = notesQuery.data ?? (notesQuery.isError ? null : undefined);
  const rehearsal = useRehearseFirst({
    serviceTypeId: planIds.serviceTypeId,
    planDate: plan.data?.sortDate,
    items: items.data,
    groups: groups.data,
    times: times.data,
  });
  const seen = useSeenSongs(planIds.planId, items.data);
  const seenTimes = useSeenTimes(planIds.planId, times.data, { shown: true });
  const changes = new Map(
    (items.data ?? []).flatMap((item): [string, string][] => {
      const note = itemChangeNote(item, seen);
      return note === null ? [] : [[item.id, note]];
    })
  );
  const header = planHeader(
    plan.data,
    types.data?.find((type) => type.id === planIds.serviceTypeId)?.name ?? "",
    timeZone,
    now
  );
  const isReady =
    plan.data !== undefined &&
    plan.data !== null &&
    types.data !== undefined &&
    times.data !== undefined &&
    items.data !== undefined &&
    groups.data !== undefined &&
    notes !== undefined;
  const shareable: ShareableBrief | null = isReady
    ? {
        page: {
          title: header.title,
          detail: header.subtitle,
          clock: briefClockLabel(items.data, times.data, timeZone),
          times: briefTimes(times.data, groups.data),
          order: briefOrder(items.data, times.data),
          notes,
          rehearsal,
          teams: briefTeams(groups.data),
        },
        writeText: () =>
          briefText(
            { title: header.title, detail: header.subtitle },
            items.data,
            times.data,
            groups.data,
            timeZone,
            rehearsal === null ? [] : rehearsalLines(rehearsal)
          ),
      }
    : null;
  const refresh = usePullToRefresh(
    async () =>
      await Promise.all([
        plan.refetch(),
        types.refetch(),
        times.refetch(),
        items.refetch(),
        groups.refetch(),
        notesQuery.refetch(),
      ])
  );
  return {
    scope: context.scope,
    timeZone,
    header,
    plan,
    times,
    items,
    groups,
    notes: notesQuery,
    rehearsal,
    changes,
    removed: removedSongs(seen),
    seenTimes,
    shareable,
    ...refresh,
  };
};

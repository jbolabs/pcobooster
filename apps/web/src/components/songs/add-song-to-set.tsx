import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { songsOnOtherSets } from "@pcobooster/planning-center-models/recent-sets";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import { previousSongBefore } from "@pcobooster/planning-center-models/song-library";
import { songPlaceOf } from "@pcobooster/planning-center-models/song-place";
import { useQueries } from "@tanstack/react-query";

import { AddSongs } from "@/components/schedule/add-songs";
import { songFromList, useAddSongsToSet } from "@/hooks/use-add-songs-to-set";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { usePlanServices } from "@/hooks/use-plan-services";
import { usePlanTimes } from "@/hooks/use-plan-times";
import { useSongPlayers } from "@/hooks/use-song-newcomers";
import { useTeamPositions } from "@/hooks/use-team-positions";

/** Choosing songs for one of the sets coming up, marking those another of them already has. */
export const AddSongToSet = ({
  plan,
  sets,
  serviceTypeId,
  timeZone,
  open,
  onOpenChange,
}: {
  plan: DatedPlan;
  /** Every set coming up, this one included. */
  sets: readonly DatedPlan[];
  serviceTypeId: string;
  timeZone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const setsWithItems = useQueries({
    queries: sets.map(({ id }) =>
      createPlanItemsQueryOptions(serviceTypeId, id)
    ),
    combine: (results) =>
      results.flatMap(({ data }, index) => {
        const set = sets[index];
        return data === undefined || set === undefined
          ? []
          : [{ plan: set, items: data }];
      }),
  });
  const items =
    setsWithItems.find((set) => set.plan.id === plan.id)?.items ?? [];
  const otherSets = new Map(
    [...songsOnOtherSets(setsWithItems, plan)].map(([songId, date]) => [
      songId,
      formatCalendarDateLabel(date, timeZone, "monthDay"),
    ])
  );
  const dayLabel = formatCalendarDateLabel(plan.sortDate, timeZone, "monthDay");
  const service = usePlanServices(serviceTypeId, plan.id, items);
  const { data: times } = usePlanTimes(serviceTypeId, plan.id);
  const { timeId } = service;
  const { afterItemId } = songPlaceOf(items, { times: times ?? [], timeId });
  const { data: groups } = useTeamPositions(
    serviceTypeId,
    plan.id,
    plan.seriesId ?? null
  );
  const players = useSongPlayers({
    serviceTypeId,
    planDate: plan.sortDate,
    items,
    groups,
    times,
    afterItemId,
  });
  const add = useAddSongsToSet(
    { serviceTypeId, planId: plan.id, timeId },
    dayLabel
  );
  return (
    <AddSongs
      open={open}
      onOpenChange={onOpenChange}
      serviceTypeId={serviceTypeId}
      planId={plan.id}
      planDate={plan.sortDate}
      previousSong={
        afterItemId === null ? null : previousSongBefore(items, afterItemId)
      }
      planSongIds={
        new Set(items.flatMap(({ song }) => (song === null ? [] : [song.id])))
      }
      players={players}
      otherSets={otherSets}
      dayLabel={dayLabel}
      service={service}
      pendingSongId={null}
      onAddList={(songs) => {
        add.mutate(songs.map(songFromList));
      }}
      onChooseSong={(song) => {
        add.mutate([
          {
            song,
            earlier: null,
            optimisticItemId: `optimistic-song-${song.id}-${crypto.randomUUID()}`,
          },
        ]);
      }}
    />
  );
};

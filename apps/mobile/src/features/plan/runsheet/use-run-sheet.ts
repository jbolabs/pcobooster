import { speculativeQuery } from "@pcobooster/client/query";
import type { PlanInsertion } from "@pcobooster/planning-center-models/plan-item-order";
import type { KeyTransition } from "@pcobooster/planning-center-models/plan-set-insights";
import { songPlaceInOrder } from "@pcobooster/planning-center-models/song-place";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";

import { useFeatures } from "../../../app-shell/features";
import { useProductClient } from "../../../app-shell/queries";
import {
  useVisibleQuery as useQuery,
  useVisibleReadSignal,
} from "../../../app-shell/visible-queries";
import { playHaptic } from "../../../design/haptics";
import { songChartHref } from "../../songs/reads";
import { useSongPath } from "../../songs/use-song-path";
import { useContentAccess } from "../content-access";
import { isPlaceholderId } from "../placeholder-ids";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { usePlanWriter } from "../use-plan-writer";
import { useRememberSongs } from "../use-seen-songs";
import { isCurrentKey, pickedSong } from "./formatting";
import { OneAtATime } from "./one-at-a-time";
import { songReads } from "./reads";
import { RunSheetRemovals } from "./removals";
import type { RowActions } from "./rows";

interface PaletteRequest {
  insertion?: PlanInsertion;
  replacing?: string;
}
const settledOnly =
  <Rest extends unknown[]>(action: (item: PlanItem, ...rest: Rest) => void) =>
  (item: PlanItem, ...rest: Rest): void => {
    if (!isPlaceholderId(item.id)) {
      action(item, ...rest);
    }
  };

export const useRunSheet = (ids: PlanIds, shown: boolean) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const readSignal = useVisibleReadSignal();
  const features = useFeatures();
  const router = useRouter();
  const songPath = useSongPath();

  const query = useQuery(planReads.items(context, ids));
  const plan = useQuery(planReads.plan(context, ids));
  const planWriter = usePlanWriter(ids);
  const writer = planWriter.content;
  const access = useContentAccess(ids.serviceTypeId);
  // Someone who builds the plan here has no need to be told what changed on it.
  useRememberSongs(
    access.canEdit && query.data !== undefined
      ? [{ planId: ids.planId, items: query.data }]
      : [],
    true
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [palette, setPalette] = useState<PaletteRequest | null>(null);
  const [transition, setTransition] = useState<{
    item: PlanItem;
    value: KeyTransition;
  } | null>(null);
  const [reordering, setReordering] = useState(false);
  const [removed, setRemoved] = useState<PlanItem[]>([]);
  const [removePresses, setRemovePresses] = useState(0);
  const [creating, setCreating] = useState(false);
  const creates = useMemo(() => new OneAtATime(setCreating), []);
  const removals = useMemo(
    () =>
      new RunSheetRemovals(
        async (id) => await writer.deleteItem(id),
        setRemoved
      ),
    [writer]
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        removals.flush();
      }
    });
    return () => {
      subscription.remove();
      removals.flush();
    };
  }, [removals]);
  // Undo goes with the tab it is on.
  useEffect(() => {
    if (!shown) {
      removals.flush();
    }
  }, [removals, shown]);
  const hidden = new Set(removed.map((item) => item.id));
  const items = (query.data ?? []).filter((item) => !hidden.has(item.id));
  const insert = (kind: "song" | "header" | "item", afterItemId?: string) => {
    if (afterItemId !== undefined && isPlaceholderId(afterItemId)) {
      return;
    }
    removals.flush();
    const insertion = afterItemId === undefined ? undefined : { afterItemId };
    if (kind === "song") {
      setPalette({ insertion: insertion ?? songPlaceInOrder(items) });
      return;
    }
    creates.run(async () => {
      const created = await writer.createItem(
        {
          itemType: kind,
          title: kind === "header" ? "New Header" : "New Item",
        },
        undefined,
        insertion
      );
      if (created !== null) {
        setSelected(created.id);
      }
    });
  };
  const requestRemove = (item: PlanItem) => {
    setSelected(null);
    setRemovePresses((count) => count + 1);
    // Two Undo bars would cover each other, so an offer from another tab ends here.
    planWriter.sendHeld();
    removals.request(item);
  };
  const save = (
    item: PlanItem,
    fields: {
      length?: number | null;
      description?: string;
      arrangement?: ArrangementOption;
      key?: KeyOption;
    }
  ) => {
    removals.flush();
    const updated = {
      ...item,
      length: fields.length === undefined ? item.length : fields.length,
      description: fields.description ?? item.description,
      ...pickedSong(item, fields.arrangement, fields.key),
    };
    void writer.updateItem(
      {
        itemId: item.id,
        length: fields.length,
        description: fields.description,
        arrangementId: fields.arrangement?.id,
        keyId: fields.key?.id,
      },
      updated
    );
  };
  const openChart = ({ id, song, arrangement, key }: PlanItem) => {
    if (song !== null) {
      const target = key === null ? null : `key-${key.id}`;
      router.push(
        songPath(songChartHref(song.id, arrangement?.id, target, id))
      );
    }
  };
  const actions: RowActions = {
    open: (item) => {
      if (!reordering) {
        setSelected(item.id);
      }
    },
    remove: requestRemove,
    insert,
    replace: (item) => {
      setSelected(null);
      removals.flush();
      setPalette({ insertion: { afterItemId: item.id }, replacing: item.id });
    },
    move: (item, offset) => {
      removals.flush();
      playHaptic("tap");
      void writer.moveItem(item.id, offset);
    },
    length: (item, length) => {
      if (item.length !== length) {
        save(item, { length });
      }
    },
    key: (item, arrangement, key) => {
      if (!isCurrentKey(item, arrangement, key)) {
        save(item, { arrangement, key });
      }
    },
    prefetch: (item) => {
      const songId = item.song?.id;
      if (songId !== undefined) {
        void context.scheduler.runSpeculative(async () => {
          await cache.query(
            speculativeQuery(
              songReads.options(context, ids.serviceTypeId, songId)
            )
          );
        }, readSignal());
      }
    },
    transition: (item, value) => {
      setTransition({ item, value });
    },
    chart: features.chordCharts ? openChart : null,
  };
  // A row Planning Center hasn't created yet takes no actions (its writes would name a placeholder).
  const rowActions: RowActions = {
    ...actions,
    open: settledOnly(actions.open),
    remove: settledOnly(actions.remove),
    replace: settledOnly(actions.replace),
    move: settledOnly(actions.move),
    length: settledOnly(actions.length),
    key: settledOnly(actions.key),
    transition: settledOnly(actions.transition),
  };
  return {
    query,
    plan,
    writer,
    access,
    selected,
    setSelected,
    palette,
    setPalette,
    transition,
    setTransition,
    reordering,
    setReordering,
    creating,
    removed,
    /** How many times Remove was pressed; each press puts up a fresh tap shield. */
    removePresses,
    removals,
    items,
    insert,
    actions: rowActions,
    save,
  };
};

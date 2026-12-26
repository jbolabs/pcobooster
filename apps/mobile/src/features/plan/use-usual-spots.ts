import { closeSpots, openSpots } from "@pcobooster/client/open-spots";
import { usualSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type {
  UsualSpot,
  UsualSpots,
} from "@pcobooster/planning-center-models/usual-staffing";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { playHaptic } from "../../design/haptics";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { useToasts } from "../../lib/toasts";
import { useOfferUndo } from "../../lib/undo";
import { HeldWrite } from "./held-write";
import { planReads } from "./reads";
import type { PlanIds } from "./reads";
import { listFormat } from "./roster";
import { usualStaffingQuery } from "./usual-staffing";

/** "1 spot", "19 spots". */
export const spotsLabel = (count: number): string =>
  `${count} ${count === 1 ? "spot" : "spots"}`;

export const spotsOf = (usual: UsualSpots | null): readonly UsualSpot[] =>
  usual?.teams.flatMap(({ spots }) => spots) ?? [];

/** Names the teams whose spots can't be opened here; null when there are none. */
export const leftOutNote = ({ splitTeamNames }: UsualSpots): string | null =>
  splitTeamNames.length === 0
    ? null
    : `Leaves out ${listFormat([...splitTeamNames])}, scheduled by service time.`;

/** The spots recent plans filled; null until that is known, or when they say too little. */
export const useUsualSpots = (
  serviceTypeId: string,
  isWanted: boolean
): UsualSpots | null => {
  const context = useProductClient();
  const cache = useQueryClient();
  const orgTimeZone = useOrgTimeZone();
  const now = useClock().now();
  const { data: usual } = useQuery({
    ...usualStaffingQuery(context, cache, serviceTypeId, { now, orgTimeZone }),
    enabled: isWanted,
  });
  const hasUsual = usual !== undefined && usual !== null;
  const { data: all } = useQuery({
    ...planReads.positions(context, serviceTypeId),
    enabled: isWanted && hasUsual,
  });
  return useMemo(
    () =>
      isWanted && hasUsual && all !== undefined ? usualSpots(usual, all) : null,
    [all, hasUsual, isWanted, usual]
  );
};

interface Opened {
  readonly ids: readonly string[];
  readonly count: number;
}

const NOTHING: Opened = { ids: [], count: 0 };

/** Opens spots on a plan, then closes the sheet and offers one Undo for all of them. */
export const useOpenSpots = (ids: PlanIds, onClose: () => void) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const toasts = useToasts();
  const offerUndo = useOfferUndo();
  const isBusy = useRef(false);
  const [isOpening, setIsOpening] = useState(false);
  /** Everything opened from here, kept across a retry so Undo covers it all. */
  const opened = useRef(NOTHING);
  const [failed, setFailed] = useState<readonly UsualSpot[]>([]);
  const refresh = async () => {
    await cache.invalidateQueries({
      queryKey: planReads.groups(context, ids).queryKey,
    });
  };

  const offer = async ({ ids: openedIds, count }: Opened) => {
    const held = new HeldWrite();
    offerUndo(`Opened ${spotsLabel(count)}`, held);
    if (await held.released) {
      return;
    }
    try {
      await closeSpots(context.client, ids, openedIds);
    } catch {
      toasts.showError("Couldn’t undo. Some spots are still open.");
    }
    await refresh();
  };

  /** The plan shows its new spots only now: showing them sooner would take the sheet away. */
  const close = () => {
    onClose();
    if (opened.current.count > 0) {
      void refresh();
      void offer(opened.current);
    }
  };

  const open = async (spots: readonly UsualSpot[]) => {
    // A second tap can land before the button turns off.
    if (isBusy.current) {
      return;
    }
    isBusy.current = true;
    setIsOpening(true);
    const result = await openSpots(context.client, ids, spots);
    isBusy.current = false;
    setIsOpening(false);
    opened.current = {
      ids: [...opened.current.ids, ...result.openedIds],
      count: opened.current.count + result.openedCount,
    };
    setFailed(result.failed);
    if (result.failed.length > 0) {
      playHaptic("error");
      return;
    }
    if (opened.current.count === 0) {
      // They were open already, so the plan here is out of date.
      void refresh();
    }
    close();
  };
  return { open, close, isOpening, failed };
};

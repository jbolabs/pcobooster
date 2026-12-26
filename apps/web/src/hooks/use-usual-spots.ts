import { usualSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualSpots } from "@pcobooster/planning-center-models/usual-staffing";
import { useMemo } from "react";

import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { useServiceTypePositions } from "@/hooks/use-service-type-positions";
import { useUsualStaffing } from "@/hooks/use-usual-staffing";

/**
 * The spots recent plans filled; null until that is known, when they say too little, or when this
 * person can't open them.
 */
export const useUsualSpots = (
  serviceTypeId: string,
  isWanted: boolean
): UsualSpots | null => {
  const abilities = useServiceTypeAbilities(serviceTypeId);
  // Someone who schedules only the teams they lead can't set up a whole plan.
  const isOffered = isWanted && abilities?.scheduleAllTeams === true;
  const { data: usual } = useUsualStaffing(serviceTypeId, isOffered);
  const hasUsual = usual !== undefined && usual !== null;
  const { data: all } = useServiceTypePositions(
    serviceTypeId,
    isOffered && hasUsual
  );
  return useMemo(
    () =>
      isOffered && hasUsual && all !== undefined
        ? usualSpots(usual, all)
        : null,
    [all, hasUsual, isOffered, usual]
  );
};

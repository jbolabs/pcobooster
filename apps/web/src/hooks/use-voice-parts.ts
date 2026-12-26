import { ownPartOn } from "@pcobooster/client/song-files";
import type { OwnPart, VoiceParts } from "@pcobooster/client/song-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { voicePartsOf } from "@pcobooster/planning-center-models/voice-part";
import { useMemo } from "react";

import { useMyScheduledServices } from "@/hooks/use-my-scheduled-services";

export interface PlanVoiceParts {
  readonly voiceParts: VoiceParts;
  /** The recordings of the part the reader sings on this plan. */
  readonly ownPart: OwnPart;
}

/**
 * Which recordings teach which voice, and which are the reader's own. Their position is read only
 * when some recording names a part.
 */
export const useVoiceParts = (
  planId: string,
  files: readonly PlanFile[]
): PlanVoiceParts => {
  const voiceParts = useMemo(() => voicePartsOf(files), [files]);
  const { data } = useMyScheduledServices(voiceParts.size > 0);
  return useMemo(
    () => ({
      voiceParts,
      ownPart: ownPartOn(
        planId,
        voiceParts,
        data?.pages.flatMap(({ entries }) => entries) ?? []
      ),
    }),
    [data, planId, voiceParts]
  );
};

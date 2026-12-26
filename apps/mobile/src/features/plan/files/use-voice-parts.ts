import { ownPartOn } from "@pcobooster/client/song-files";
import type { OwnPart, VoiceParts } from "@pcobooster/client/song-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { voicePartsOf } from "@pcobooster/planning-center-models/voice-part";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery } from "../../../app-shell/visible-queries";
import { myScheduleReads } from "../../my-schedule/data";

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
  const context = useProductClient();
  const voiceParts = voicePartsOf(files);
  const { data } = useVisibleQuery({
    ...myScheduleReads.schedule(context),
    enabled: voiceParts.size > 0,
  });
  return {
    voiceParts,
    ownPart: ownPartOn(planId, voiceParts, data?.entries ?? []),
  };
};

import {
  otherTimeIdsOf,
  rehearsalLines,
} from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { useOrgTimeZone } from "../../lib/environment";
import { planReads } from "../plan/reads";
import type { MyScheduleEntry } from "./data";

/** When the person rehearses for one service, a line each; `text` is null until it is known. */
export const useRehearsals = (
  { service, positions }: MyScheduleService<MyScheduleEntry>,
  isOnScreen: boolean
): { readonly id: string; readonly text: string | null }[] => {
  const context = useProductClient();
  const orgTimeZone = useOrgTimeZone();
  const timeIds = otherTimeIdsOf(positions);
  const { data, isError } = useVisibleQuery({
    ...planReads.times(context, service),
    enabled: isOnScreen && timeIds.length > 0,
  });
  return data === undefined
    ? timeIds.map((id) => ({
        id,
        text: isError ? "Couldn’t load a rehearsal time" : null,
      }))
    : rehearsalLines(service, timeIds, data, orgTimeZone);
};

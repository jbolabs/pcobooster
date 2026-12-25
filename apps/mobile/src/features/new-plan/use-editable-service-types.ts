import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import type { ServiceType } from "@pcobooster/planning-center-models/types";

import { sharedReads, useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";

/** The service types the person can add plans to; empty in the read-only demo. */
export const useEditableServiceTypes = (
  serviceTypes: readonly ServiceType[]
): readonly ServiceType[] => {
  const context = useProductClient();
  const { data: access } = useQuery(sharedReads.access(context));
  const { data: accounts } = useQuery(sharedReads.accounts(context));
  if (access === undefined || accounts === undefined || accounts.demo) {
    return [];
  }
  return serviceTypes.filter(
    ({ id }) => serviceTypeAbilities(access, id).editPlans
  );
};

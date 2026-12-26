import type { ServiceType } from "@pcobooster/planning-center-models/types";

import { useEditableServiceTypes } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";

const NO_SERVICE_TYPES: readonly ServiceType[] = [];

/** The service types whose plans the person can add songs to, none until they are known. */
export const usePlansToAddTo = () => {
  const { data: serviceTypes } = useServiceTypes();
  return useEditableServiceTypes(serviceTypes ?? NO_SERVICE_TYPES);
};

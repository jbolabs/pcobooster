import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanTimes } from "@/hooks/use-plan-times";

export interface PlanService {
  readonly timeId: string;
  readonly label: string;
}

export interface ServiceChoice {
  /** The services the plan holds in one order; empty when there is nothing to choose. */
  readonly services: readonly PlanService[];
  readonly timeId: string | null;
  readonly choose: (timeId: string) => void;
}

export const planServicesOf = (
  items: readonly PlanItem[],
  times: readonly PlanTime[],
  timeZone: string
): PlanService[] =>
  (servicePartsOf(items, times) ?? []).map(({ time }) => ({
    timeId: time.id,
    label: formatTimeOfDay(time.startsAt, timeZone),
  }));

/** Which of a plan's services songs are for, when it holds several in one order. */
export const usePlanServices = (
  serviceTypeId: string,
  planId: string,
  items: readonly PlanItem[]
): ServiceChoice => {
  const timeZone = useOrganizationTimeZone();
  const { data: times } = usePlanTimes(serviceTypeId, planId);
  const [chosen, setChosen] = useState<string | null>(null);
  const services = planServicesOf(items, times ?? [], timeZone);
  const service =
    services.find(({ timeId }) => timeId === chosen) ?? services[0];
  return { services, timeId: service?.timeId ?? null, choose: setChosen };
};

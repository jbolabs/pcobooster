import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";

/**
 * What is left of a time's edit once a save of it is answered: the fields changed since it was
 * sent, over `answered`, the time as it now stands. Null when nothing was changed meanwhile.
 */
export const newerPlanTimeEdit = (
  current: EditablePlanTime,
  sent: EditablePlanTime,
  answered: EditablePlanTime
): EditablePlanTime | null => {
  if (current === sent) {
    return null;
  }
  const pick = <Field extends keyof EditablePlanTime>(
    field: Field
  ): EditablePlanTime[Field] =>
    current[field] === sent[field] ? answered[field] : current[field];
  return {
    name: pick("name"),
    timeType: pick("timeType"),
    startDate: pick("startDate"),
    startTime: pick("startTime"),
    endDate: pick("endDate"),
    endTime: pick("endTime"),
    assignedTeamIds: pick("assignedTeamIds"),
    assignedPositionIds: pick("assignedPositionIds"),
    assignedPlanPersonIds: pick("assignedPlanPersonIds"),
  };
};

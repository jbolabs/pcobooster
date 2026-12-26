import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";

/** One change to a plan's times, kept so it can be taken back. */
export type TimeChange =
  | {
      kind: "edit";
      timeId: string;
      from: EditablePlanTime;
      to: EditablePlanTime;
    }
  | { kind: "add"; timeId: string }
  /** Kept only until the removal is sent to Planning Center. */
  | { kind: "remove"; timeId: string; restore: () => void };

export type TimeUndo =
  | { kind: "edit"; timeId: string; edit: EditablePlanTime }
  | Exclude<TimeChange, { kind: "edit" }>;

type FieldValue = EditablePlanTime[keyof EditablePlanTime];

/** Ids in any order are the same. */
const comparable = (value: FieldValue): string =>
  [value].flat().toSorted().join("\n");

const isSame = (a: FieldValue, b: FieldValue): boolean =>
  comparable(a) === comparable(b);

/** `now` without the change from `from` to `to`. Fields changed again since stay as they are. */
const takeBack = (
  now: EditablePlanTime,
  { from, to }: Pick<Extract<TimeChange, { kind: "edit" }>, "from" | "to">
): EditablePlanTime | null => {
  let changes = false;
  const pick = <Field extends keyof EditablePlanTime>(
    field: Field
  ): EditablePlanTime[Field] => {
    if (isSame(from[field], to[field]) || !isSame(now[field], to[field])) {
      return now[field];
    }
    changes = true;
    return from[field];
  };
  const edit: EditablePlanTime = {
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
  return changes ? edit : null;
};

/**
 * What taking back the last change means now, and the changes left after it. Skips changes that
 * can't be taken back any more, such as one to a time that is gone.
 */
export const lastTimeUndo = (
  changes: readonly TimeChange[],
  shown: ReadonlyMap<string, EditablePlanTime>
): { undo: TimeUndo; rest: readonly TimeChange[] } | null => {
  for (const [index, change] of [...changes.entries()].toReversed()) {
    const rest = changes.slice(0, index);
    const now = shown.get(change.timeId);
    if (change.kind === "remove") {
      return { undo: change, rest };
    }
    if (now !== undefined) {
      if (change.kind === "add") {
        return { undo: change, rest };
      }
      const edit = takeBack(now, change);
      if (edit !== null) {
        return { undo: { kind: "edit", timeId: change.timeId, edit }, rest };
      }
    }
  }
  return null;
};

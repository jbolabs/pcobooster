import type {
  CreatePlanInput,
  PlanTemplate,
} from "@pcobooster/contracts/http/catalog";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  datedPlanLabel,
  suggestPlanSources,
} from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";

/** What a new plan is copied from; null for a blank one. */
export type PlanSource = NonNullable<CreatePlanInput["source"]> | null;

export const sameSource = (left: PlanSource, right: PlanSource): boolean =>
  left?.kind === right?.kind && left?.id === right?.id;

const noon = (day: string): Date => new Date(`${day}T12:00:00Z`);

/** "Apr 5, 2026" for a calendar day (YYYY-MM-DD). */
export const planDayLabel = (day: string): string =>
  formatCalendarDateLabel(noon(day), "UTC", "monthDayYear");

/** "Mar 7, Mar 14, Mar 21" for several calendar days. */
export const planDaysLabel = (days: readonly string[]): string =>
  days
    .map((day) => formatCalendarDateLabel(noon(day), "UTC", "monthDay"))
    .join(", ");

interface DescribedSource {
  readonly name: string;
  /** The past plan's day. */
  readonly day: string | null;
}

/** A source in the words its row in the list uses. */
export const describeSource = (
  source: PlanSource,
  {
    plans,
    pastPlans,
    templates,
    day,
  }: {
    readonly plans: readonly DatedPlan[];
    readonly pastPlans: readonly DatedPlan[];
    readonly templates: readonly PlanTemplate[];
    readonly day: string;
  }
): DescribedSource => {
  if (source === null) {
    return { name: "Blank plan", day: null };
  }
  if (source.kind === "template") {
    const template = templates.find(({ id }) => id === source.id);
    return { name: template?.name ?? "Template", day: null };
  }
  const dated = plans.find(({ plan }) => plan.id === source.id);
  if (dated === undefined) {
    return { name: "Earlier plan", day: null };
  }
  const suggestion = suggestPlanSources(pastPlans, day).find(
    ({ plan }) => plan.id === source.id
  );
  return {
    name: suggestion?.reason ?? datedPlanLabel(dated) ?? "Untitled",
    day: dated.day,
  };
};

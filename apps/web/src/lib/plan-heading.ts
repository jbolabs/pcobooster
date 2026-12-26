import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import type { Plan } from "@pcobooster/planning-center-models/types";

export const formatHeaderPlanDate = (
  date: Date | string | undefined,
  orgTimeZone: string
) => {
  if (date === undefined || date === "") {
    return "No date";
  }
  const dateObj = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dateObj.getTime())) {
    return "Invalid date";
  }

  return formatPlanDate(dateObj, orgTimeZone);
};

const escapeRegExp = (value: string): string =>
  value.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** A title without the service type's name, which the heading already shows. */
const withoutServiceType = (title: string, serviceTypeName: string): string => {
  const isServiceType = (value: string): boolean =>
    value.localeCompare(serviceTypeName, undefined, {
      sensitivity: "accent",
    }) === 0;
  if (serviceTypeName === "") {
    return title;
  }
  const rest = title
    .replace(
      new RegExp(`^${escapeRegExp(serviceTypeName)}\\s*[-:|]\\s*`, "iu"),
      ""
    )
    .trim();
  return isServiceType(rest) ? "" : rest;
};

/** What sets a plan apart from its service type: its title and series, without the type's name. */
export const buildPlanSubtitle = (
  serviceTypeName: string,
  planTitle: string | undefined,
  seriesTitle?: string
): string | null => {
  const parts = [planTitle, seriesTitle]
    .map((part) =>
      withoutServiceType((part ?? "").trim(), serviceTypeName.trim())
    )
    .filter((part) => part !== "");
  return parts.length === 0 ? null : [...new Set(parts)].join(" · ");
};

export interface PlanSubtitles {
  /** What every plan in the list has in common; null when nothing. */
  readonly shared: string | null;
  readonly subtitles: ReadonlyMap<string, string | null>;
}

const sharedValue = (values: readonly string[]): string | undefined =>
  values.length > 1 && new Set(values).size === 1 ? values[0] : undefined;

/**
 * What names each plan in a list. A title or series every plan shares is said once, for
 * the list, and left off each plan.
 */
export const planSubtitlesOf = (
  serviceTypeName: string,
  plans: readonly Pick<Plan, "id" | "title" | "seriesTitle">[]
): PlanSubtitles => {
  const title = sharedValue(plans.map((plan) => plan.title.trim()));
  const series = sharedValue(
    plans.map((plan) => plan.seriesTitle?.trim() ?? "")
  );
  return {
    shared: buildPlanSubtitle(serviceTypeName, title, series),
    subtitles: new Map(
      plans.map((plan) => [
        plan.id,
        buildPlanSubtitle(
          serviceTypeName,
          title === undefined && plan.title.trim() !== series
            ? plan.title
            : undefined,
          series === undefined ? plan.seriesTitle : undefined
        ),
      ])
    ),
  };
};

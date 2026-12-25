import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";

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

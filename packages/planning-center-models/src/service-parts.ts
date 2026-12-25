/** Plans that hold several services in one order, such as a morning and an evening under headers. */
import {
  serviceSlot,
  summarizeOrder,
  summarizeTimes,
} from "@pcobooster/planning-center-models/plan-overview";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";

export interface ServicePart {
  readonly time: PlanTime;
  /** The service's own items in order, starting with its header. */
  readonly items: readonly PlanItem[];
}

export type HalfOfDay = "am" | "pm";

/** Lowercase words only: "*** A.M. SERVICE ***" is "am service". */
const wordsOf = (text: string): string =>
  text
    .toLowerCase()
    .replaceAll(/\b(?<half>[ap])\.\s?m\b\.?/gu, "$<half>m")
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const WHICH =
  "(?:morning|afternoon|evening|night|am|pm|first|second|third|1st|2nd|3rd|early|late)";
const NAMES_A_SERVICE = new RegExp(
  `^(?:\\d+ )*${WHICH}$|\\b${WHICH} (?:worship )?(?:service|gathering|mass)\\b`,
  "u"
);
/** "No evening service", "After the morning service". */
const NOT_THE_SERVICE = /\b(?:no|after|before|between|end)\b/u;

const isServiceHeader = (title: string, names: readonly string[]): boolean => {
  const words = wordsOf(title);
  return (
    !NOT_THE_SERVICE.test(words) &&
    (NAMES_A_SERVICE.test(words) ||
      names.some((name) => ` ${words} `.includes(` ${name} `)))
  );
};

const ONLY_SAYS_WHEN = new RegExp(
  `^(?:(?:\\d+|the|\\p{L}+day|worship|service|${WHICH})(?: |$))+$`,
  "u"
);

/** Which half of the day the text names; null when it names neither, or both. */
export const halfNamedIn = (text: string): HalfOfDay | null => {
  const words = wordsOf(text);
  const isMorning = /(?<!\p{L})(?:am|morning)(?!\p{L})/u.test(words);
  const isEvening = /(?<!\p{L})(?:pm|evening)(?!\p{L})/u.test(words);
  if (isMorning === isEvening) {
    return null;
  }
  return isMorning ? "am" : "pm";
};

/** The service that starts at a header such as "Sunday evening", as far as its words tell. */
export const halfStartingAt = (header: string): HalfOfDay | null =>
  isServiceHeader(header, []) ||
  (ONLY_SAYS_WHEN.test(wordsOf(header)) &&
    !NOT_THE_SERVICE.test(wordsOf(header)))
    ? halfNamedIn(header)
    : null;

/**
 * The plan's services with their own items, when its headers say where each one starts. Null when
 * the order is one service, or one order repeated: it takes as many service times as headers
 * that each name a different service. What comes before the first header belongs to the first.
 */
export const servicePartsOf = (
  items: readonly PlanItem[],
  times: readonly PlanTime[]
): ServicePart[] | null => {
  const services = summarizeTimes(times).times.filter(
    ({ timeType }) => timeType === "service"
  );
  const names = services.flatMap(({ name }) => wordsOf(name) || []);
  // Services that share a name, such as "Service", can't be told apart by it.
  const ownNames = new Set(names).size === services.length ? names : [];
  const ordered = items.toSorted((a, b) => a.sequence - b.sequence);
  const headers = ordered.flatMap((item, index) =>
    item.itemType === "header" && isServiceHeader(item.title, ownNames)
      ? [{ index, words: wordsOf(item.title) }]
      : []
  );
  if (
    services.length < 2 ||
    headers.length !== services.length ||
    new Set(headers.map(({ words }) => words)).size !== headers.length
  ) {
    return null;
  }
  return services.map((time, part) => ({
    time,
    items: ordered.slice(
      part === 0 ? 0 : headers[part]?.index,
      headers[part + 1]?.index
    ),
  }));
};

export interface ServiceLength {
  /** The service these items are for; null when the order is for the whole plan. */
  readonly time: PlanTime | null;
  readonly items: readonly PlanItem[];
  readonly planned: number;
  /** How long the service has; null when that can't be told. */
  readonly slot: number | null;
  /**
   * Every song has a length and the order fills at least half its time. Short of that, time looks
   * spare that something not planned yet will take.
   */
  readonly isComplete: boolean;
}

const lengthOf = (
  time: PlanTime | null,
  items: readonly PlanItem[],
  times: readonly PlanTime[]
): ServiceLength => {
  const { serviceLength, songsWithoutLength } = summarizeOrder(items);
  const slot = serviceSlot(times, serviceLength);
  return {
    time,
    items,
    planned: serviceLength,
    slot,
    isComplete: songsWithoutLength === 0 && serviceLength * 2 >= (slot ?? 0),
  };
};

/** What is planned against the time there is, for each service the order holds. */
export const serviceLengths = (
  items: readonly PlanItem[],
  times: readonly PlanTime[]
): ServiceLength[] =>
  servicePartsOf(items, times)?.map((part) =>
    lengthOf(part.time, part.items, [part.time])
  ) ?? [lengthOf(null, items, times)];

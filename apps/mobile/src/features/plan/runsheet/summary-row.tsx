import { HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  listRowBackground,
  listRowInsets,
  listRowSeparator,
} from "@expo/ui/swift-ui/modifiers";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { serviceLengths } from "@pcobooster/planning-center-models/service-parts";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";
import { likelyServiceLength } from "@pcobooster/planning-center-models/usual-length";
import type { ReactNode } from "react";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { useIsAccessibilitySize } from "../../../design/use-accessibility-size";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { offlineLabel } from "../../practice/offline-label";
import type { SavedSetControls } from "../../practice/use-saved-set";
import { NativeLabel } from "../native-label";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { fitLabel, lengthLabel } from "./formatting";
import { usePastRunSheets } from "./use-usual-length";

/** Whether the service is today or later, so its plan can still be cut to fit. */
const useCanStillChange = (planDate: Date | undefined): boolean => {
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  return (
    planDate !== undefined &&
    formatCalendarDayInTimeZone(planDate, timeZone) >=
      formatCalendarDayInTimeZone(now, timeZone)
  );
};

/** What the service really takes: what it ran, or what it likely will while it can still change. */
const useRealLength = (
  items: readonly PlanItem[],
  serviceTypeId: string,
  canStillChange: boolean
): { length: number; hasRun: boolean } | null => {
  const ran = serviceRanLength(items);
  const isWanted = canStillChange && ran === null && items.length > 0;
  const past = usePastRunSheets(serviceTypeId, isWanted);
  if (ran !== null) {
    return { length: ran, hasRun: true };
  }
  const likely =
    isWanted && past !== null ? likelyServiceLength(items, past) : null;
  return likely === null ? null : { length: likely, hasRun: false };
};

/** "15:30 to spare", "2:00 too long", "likely 61:40", or two of them. */
const Fit = ({
  fit,
  real,
  slot,
}: {
  fit: ReturnType<typeof fitLabel>;
  real: ReturnType<typeof useRealLength>;
  slot: number | null;
}) => {
  const realFit =
    real === null || real.hasRun ? null : fitLabel(real.length, slot);
  const isOver = fit?.isOver === true || realFit?.isOver === true;
  const parts = [
    ...(fit === null ? [] : [fit.text]),
    ...(real === null
      ? []
      : [`${real.hasRun ? "ran" : "likely"} ${lengthLabel(real.length)}`]),
    // Planned to fit and likely not to is worth its own words.
    ...(realFit?.isOver === true && fit?.isOver !== true ? [realFit.text] : []),
  ];
  return parts.length === 0 ? null : (
    <NativeLabel
      font="footnote"
      color={isOver ? "statusDeclinedText" : "inkSecondary"}
      tabular
    >
      {parts.join(", ")}
    </NativeLabel>
  );
};

/** Two labels at either end of a line, or on their own lines at the largest text sizes. */
const Ends = ({
  children: [first, last],
}: {
  children: [ReactNode, ReactNode];
}) =>
  // Side by side there, a length would break in two.
  useIsAccessibilitySize() ? (
    <VStack alignment="leading">
      {first}
      {last}
    </VStack>
  ) : (
    <HStack>
      {first}
      <Spacer />
      {last}
    </HStack>
  );

/** How long one service is planned and whether it fits its time. */
const LengthLine = ({
  length: { items, planned, slot, isComplete },
  label,
  serviceTypeId,
  canStillChange,
}: {
  length: ServiceLength;
  label: string;
  serviceTypeId: string;
  canStillChange: boolean;
}) => {
  const real = useRealLength(items, serviceTypeId, canStillChange);
  const measured =
    planned === 0 || !canStillChange ? null : fitLabel(planned, slot);
  // Time looks spare that a song without a length will take.
  const fit = measured?.isOver === false && !isComplete ? null : measured;
  return (
    <Ends>
      <NativeLabel font="footnote" color="inkSecondary" tabular>
        {label}
      </NativeLabel>
      <Fit fit={fit} real={real} slot={slot} />
    </Ends>
  );
};

/** How long the order runs and whether that fits, above it; each service on its own line. */
export const SummaryRow = ({
  items,
  ids,
  plan,
  savedSet,
}: {
  items: readonly PlanItem[];
  ids: PlanIds;
  plan: Plan | null | undefined;
  savedSet: SavedSetControls | null;
}) => {
  const timeZone = useOrgTimeZone();
  const times = useQuery(planReads.times(useProductClient(), ids));
  const canStillChange = useCanStillChange(plan?.sortDate);
  const lengths = serviceLengths(items, times.data ?? []);
  const saved = offlineLabel(savedSet);
  return (
    <VStack
      alignment="leading"
      spacing={4}
      modifiers={[
        listRowInsets({ top: 0, leading: 16, trailing: 16, bottom: 0 }),
        listRowSeparator("hidden"),
        listRowBackground("clear"),
      ]}
    >
      {lengths.map((length, index) => (
        <LengthLine
          key={length.time?.id ?? "all"}
          length={length}
          label={[
            length.time === null
              ? `${lengthLabel(length.planned)} planned`
              : `${formatTimeOfDay(length.time.startsAt, timeZone)}, ${lengthLabel(length.planned)} planned`,
            ...(index === 0 ? saved : []),
          ].join(" · ")}
          serviceTypeId={ids.serviceTypeId}
          canStillChange={canStillChange}
        />
      ))}
    </VStack>
  );
};

import { HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  listRowBackground,
  listRowInsets,
  listRowSeparator,
} from "@expo/ui/swift-ui/modifiers";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  formatTimeOfDay,
  summarizeOrder,
} from "@pcobooster/planning-center-models/plan-overview";
import { serviceLengths } from "@pcobooster/planning-center-models/service-parts";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";
import { likelyServiceLength } from "@pcobooster/planning-center-models/usual-length";
import type { ReactNode } from "react";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { CARD_HEADER_TINT } from "../../../components/card-header";
import {
  resolvedTokenColor,
  tintedTokenColor,
  useColorVariant,
} from "../../../design/colors";
import { useIsAccessibilitySize } from "../../../design/use-accessibility-size";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { offlineLabel } from "../../practice/offline-label";
import type { SavedSetControls } from "../../practice/use-saved-set";
import { NativeLabel } from "../native-label";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { fitLabel, lengthLabel, summaryCounts } from "./formatting";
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

const RealLength = ({
  length,
  hasRun,
  slot,
}: {
  length: number;
  hasRun: boolean;
  slot: number | null;
}) => {
  const fit = hasRun ? null : fitLabel(length, slot);
  const label = `${hasRun ? "ran" : "likely"} ${lengthLabel(length)}`;
  return fit?.isOver === true ? (
    <NativeLabel font="footnote" color="statusDeclinedText" tabular>
      {`${label}, ${fit.text}`}
    </NativeLabel>
  ) : (
    <NativeLabel font="footnote" color="inkSecondary" tabular>
      {label}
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

/** Whether one service fits its time, named by when it starts if the order holds several. */
const FitLine = ({
  length: { time, items, planned, slot, isComplete },
  serviceTypeId,
  canStillChange,
}: {
  length: ServiceLength;
  serviceTypeId: string;
  canStillChange: boolean;
}) => {
  const timeZone = useOrgTimeZone();
  const real = useRealLength(items, serviceTypeId, canStillChange);
  const measured =
    planned === 0 || !canStillChange ? null : fitLabel(planned, slot);
  // Time looks spare that a song without a length will take.
  const fit = measured?.isOver === false && !isComplete ? null : measured;
  if (fit === null && real === null && (time === null || planned === 0)) {
    return null;
  }
  const service =
    time === null
      ? []
      : [
          `${formatTimeOfDay(time.startsAt, timeZone)} · ${lengthLabel(planned)}`,
        ];
  return (
    <Ends>
      <NativeLabel
        font="footnote"
        color={fit?.isOver === true ? "statusDeclinedText" : "inkSecondary"}
        tabular
      >
        {[...service, ...(fit === null ? [] : [fit.text])].join(", ")}
      </NativeLabel>
      {real === null ? null : <RealLength {...real} slot={slot} />}
    </Ends>
  );
};

/** What the order holds and how long it runs, as the card's first row. */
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
  const variant = useColorVariant();
  const times = useQuery(planReads.times(useProductClient(), ids));
  const canStillChange = useCanStillChange(plan?.sortDate);
  const order = summarizeOrder(items);
  const lengths = serviceLengths(items, times.data ?? []);
  return (
    <VStack
      alignment="leading"
      spacing={2}
      modifiers={[
        listRowInsets({ top: 8, leading: 16, trailing: 16, bottom: 8 }),
        listRowSeparator("hidden"),
        listRowBackground(
          // Only one tinted row at a time: a section header below brings its own tint.
          items[0]?.itemType === "header"
            ? resolvedTokenColor("surfaceCard", variant)
            : tintedTokenColor(
                "surfaceMuted",
                "surfaceCard",
                variant,
                CARD_HEADER_TINT
              )
        ),
      ]}
    >
      <Ends>
        <NativeLabel font="subheadline" weight="semibold">
          {[
            summaryCounts(order.songs.length, order.itemCount),
            ...offlineLabel(savedSet),
          ].join(" · ")}
        </NativeLabel>
        <NativeLabel font="subheadline" color="inkSecondary" tabular>
          {lengthLabel(order.serviceLength)}
        </NativeLabel>
      </Ends>
      {lengths.map((length) => (
        <FitLine
          key={length.time?.id ?? "all"}
          length={length}
          serviceTypeId={ids.serviceTypeId}
          canStillChange={canStillChange}
        />
      ))}
    </VStack>
  );
};

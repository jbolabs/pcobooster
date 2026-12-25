import { HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  listRowBackground,
  listRowInsets,
  listRowSeparator,
} from "@expo/ui/swift-ui/modifiers";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { serviceRanLength } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  serviceSlot,
  summarizeOrder,
} from "@pcobooster/planning-center-models/plan-overview";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";
import { likelyServiceLength } from "@pcobooster/planning-center-models/usual-length";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { CARD_HEADER_TINT } from "../../../components/card-header";
import {
  resolvedTokenColor,
  tintedTokenColor,
  useColorVariant,
} from "../../../design/colors";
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
  const real = useRealLength(items, ids.serviceTypeId, canStillChange);
  const order = summarizeOrder(items);
  const slot = serviceSlot(times.data ?? [], order.serviceLength);
  const planned =
    order.serviceLength === 0 || !canStillChange
      ? null
      : fitLabel(order.serviceLength, slot);
  // Time looks spare that a song without a length will take.
  const fit =
    planned?.isOver === false && order.songsWithoutLength > 0 ? null : planned;
  return (
    <VStack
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
      <HStack>
        <NativeLabel font="subheadline" weight="semibold">
          {[
            summaryCounts(order.songs.length, order.itemCount),
            ...offlineLabel(savedSet),
          ].join(" · ")}
        </NativeLabel>
        <Spacer />
        <NativeLabel font="subheadline" color="inkSecondary" tabular>
          {lengthLabel(order.serviceLength)}
        </NativeLabel>
      </HStack>
      {fit === null && real === null ? null : (
        <HStack>
          {fit === null ? null : (
            <NativeLabel
              font="footnote"
              color={fit.isOver ? "statusDeclinedText" : "inkSecondary"}
              tabular
            >
              {fit.text}
            </NativeLabel>
          )}
          <Spacer />
          {real === null ? null : <RealLength {...real} slot={slot} />}
        </HStack>
      )}
    </VStack>
  );
};

import {
  Button,
  DatePicker,
  Host,
  HStack,
  Image,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  accessibilityLabel,
  buttonStyle,
  datePickerStyle,
  environment,
  font,
  frame,
  labelsHidden,
  lineLimit,
  multilineTextAlignment,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { churchOccasion } from "@pcobooster/planning-center-models/new-plan";
import type { ServiceType } from "@pcobooster/planning-center-models/types";

import { FieldRow, MenuRow } from "../../components/menu-row";
import { resolvedTokenColor, useColorVariant } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";

const PLAN_COUNTS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** As tall as the menus above it. */
const SOURCE_MIN_HEIGHT = 34;

const SourceRow = ({
  name,
  onPress,
}: {
  name: string | null;
  onPress: () => void;
}) => {
  const stacked = useAccessibilityTextSize();
  const shown = name ?? "Loading…";
  return (
    <FieldRow label="Start from">
      <Button
        modifiers={[
          buttonStyle("borderless"),
          accessibilityLabel(`Start from, ${shown}`),
          accessibilityIdentifier("new-plan-source"),
        ]}
        onPress={onPress}
      >
        <HStack
          modifiers={[frame({ minHeight: SOURCE_MIN_HEIGHT })]}
          spacing={Spacing.xs}
        >
          <Text
            modifiers={
              stacked ? [multilineTextAlignment("leading")] : [lineLimit(1)]
            }
          >
            {shown}
          </Text>
          <Image
            modifiers={[font({ textStyle: "footnote", weight: "medium" })]}
            systemName="chevron.right"
          />
        </HStack>
      </Button>
    </FieldRow>
  );
};

/** The plan's service, date, number and source, each already filled in. */
export const PlanFields = ({
  serviceTypes,
  serviceTypeId,
  day,
  count,
  sourceName,
  onServiceType,
  onDay,
  onCount,
  onOpenSources,
}: {
  serviceTypes: readonly ServiceType[];
  serviceTypeId: string;
  day: string;
  count: number;
  /** What the plan starts from, once that can no longer change by itself. */
  sourceName: string | null;
  onServiceType: (serviceTypeId: string) => void;
  onDay: (day: string) => void;
  onCount: (count: number) => void;
  onOpenSources: () => void;
}) => {
  const variant = useColorVariant();
  return (
    <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
      <VStack
        modifiers={[tint(resolvedTokenColor("ink", variant))]}
        spacing={Spacing.md}
      >
        {serviceTypes.length > 1 ? (
          <MenuRow
            label="Service"
            onSelect={onServiceType}
            options={serviceTypes.map(({ id, name }) => ({
              value: id,
              title: name,
            }))}
            selection={serviceTypeId}
            testID="new-plan-service"
          />
        ) : null}
        <FieldRow label={churchOccasion(day) ?? "Date"}>
          <DatePicker
            displayedComponents={["date"]}
            modifiers={[
              // The day is a calendar date, carried as UTC noon.
              environment("timeZone", "UTC"),
              datePickerStyle("compact"),
              labelsHidden(),
              accessibilityIdentifier("new-plan-date"),
            ]}
            onDateChange={(date) => {
              onDay(formatCalendarDayInTimeZone(date, "UTC"));
            }}
            selection={new Date(`${day}T12:00:00Z`)}
            title={churchOccasion(day) ?? "Date"}
          />
        </FieldRow>
        <MenuRow
          label="How many"
          onSelect={onCount}
          options={PLAN_COUNTS.map((option) => ({
            value: option,
            title: String(option),
          }))}
          selection={count}
          testID="new-plan-count"
        />
        <SourceRow name={sourceName} onPress={onOpenSources} />
      </VStack>
    </Host>
  );
};

import {
  HStack,
  Image,
  Menu,
  Picker,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  accessibilityIdentifier,
  accessibilityLabel,
  disabled,
  font,
  frame,
  labelsHidden,
  lineLimit,
  multilineTextAlignment,
  pickerStyle,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";

import { Spacing } from "../design/metrics";
import { keepWordWhole } from "../design/single-word";
import { useAccessibilityTextSize } from "../design/text-size";

/** As tall as the date's control, so the rows are evenly spaced. */
const MENU_MIN_HEIGHT = 34;

/** A label and its control, on two lines when the text is too large to share one. */
export const FieldRow = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => {
  const title = (
    <Text modifiers={[accessibilityHidden(), ...keepWordWhole(label)]}>
      {label}
    </Text>
  );
  return useAccessibilityTextSize() ? (
    <VStack
      alignment="leading"
      modifiers={[
        frame({ maxWidth: Number.POSITIVE_INFINITY, alignment: "leading" }),
      ]}
      spacing={Spacing.xs}
    >
      {title}
      {children}
    </VStack>
  ) : (
    <HStack>
      {title}
      <Spacer />
      {children}
    </HStack>
  );
};

/** A menu with its own label: a menu picker's wraps long names and grows out of the card. */
export const MenuRow = <Value extends string | number>({
  label,
  options,
  selection,
  onSelect,
  isDisabled = false,
  testID,
}: {
  label: string;
  options: readonly { readonly value: Value; readonly title: string }[];
  selection: Value;
  onSelect: (value: Value) => void;
  isDisabled?: boolean;
  testID: string;
}) => {
  const stacked = useAccessibilityTextSize();
  const chosen = options.find(({ value }) => value === selection)?.title ?? "";
  return (
    <FieldRow label={label}>
      <Menu
        label={
          <HStack
            modifiers={[frame({ minHeight: MENU_MIN_HEIGHT })]}
            spacing={Spacing.xs}
          >
            {/* On its own line at the largest sizes, where cutting it short would hide most of it. */}
            <Text
              modifiers={
                stacked ? [multilineTextAlignment("leading")] : [lineLimit(1)]
              }
            >
              {chosen}
            </Text>
            <Image
              modifiers={[font({ textStyle: "footnote", weight: "medium" })]}
              systemName="chevron.up.chevron.down"
            />
          </HStack>
        }
        modifiers={[
          accessibilityLabel(`${label}, ${chosen}`),
          accessibilityIdentifier(testID),
          disabled(isDisabled),
        ]}
      >
        <Picker
          label={label}
          modifiers={[pickerStyle("inline"), labelsHidden()]}
          onSelectionChange={onSelect}
          selection={selection}
        >
          {options.map(({ value, title }) => (
            <Text key={value} modifiers={[tag(value)]}>
              {title}
            </Text>
          ))}
        </Picker>
      </Menu>
    </FieldRow>
  );
};

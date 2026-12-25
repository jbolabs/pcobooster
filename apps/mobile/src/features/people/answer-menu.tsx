import {
  Button,
  Divider,
  HStack,
  Host,
  Image,
  Menu,
  Text,
  Toggle,
} from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  accessibilityLabel,
  font,
  foregroundStyle,
  frame,
  lineLimit,
} from "@expo/ui/swift-ui/modifiers";

import { resolvedTokenColor, useColorVariant } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import type { CommitmentChange } from "./commitment-answers";
import { statusLabel } from "./person-detail";

const DOT_SIZE = 8;
const destructive = { role: "destructive" } as const;
const answers = [
  { change: "C", symbol: "checkmark.circle" },
  { change: "U", symbol: "clock" },
  { change: "D", symbol: "xmark.circle" },
] as const;

/** Someone's answer, and the ways to change it. */
export const AnswerMenu = ({
  status,
  label,
  testID,
  onChange,
}: {
  status: string | undefined;
  /** What VoiceOver says before the answer: the day and position. */
  label: string;
  testID: string;
  onChange: (change: CommitmentChange) => void;
}) => {
  const variant = useColorVariant();
  const current = statusLabel(status);
  return (
    <Host matchContents>
      <Menu
        label={
          <HStack
            modifiers={[frame({ minHeight: Metrics.minimumTapTarget })]}
            spacing={Spacing.xs + 2}
          >
            <Image
              modifiers={[
                foregroundStyle(
                  resolvedTokenColor(
                    current === "Confirmed"
                      ? "statusConfirmedBright"
                      : "statusPendingBright",
                    variant
                  )
                ),
              ]}
              size={DOT_SIZE}
              systemName="circle.fill"
            />
            <Text
              modifiers={[
                font({ textStyle: "subheadline" }),
                foregroundStyle(resolvedTokenColor("ink", variant)),
                lineLimit(1),
              ]}
            >
              {current}
            </Text>
            <Image
              modifiers={[
                font({ textStyle: "caption2", weight: "medium" }),
                foregroundStyle(resolvedTokenColor("inkTertiary", variant)),
              ]}
              systemName="chevron.up.chevron.down"
            />
          </HStack>
        }
        modifiers={[
          accessibilityLabel(`${label}, ${current}`),
          accessibilityIdentifier(testID),
        ]}
      >
        {answers.map(({ change, symbol }) => (
          <Toggle
            isOn={statusLabel(change) === current}
            key={change}
            label={statusLabel(change)}
            onIsOnChange={() => {
              if (statusLabel(change) !== current) {
                onChange(change);
              }
            }}
            systemImage={symbol}
          />
        ))}
        <Divider />
        <Button
          {...destructive}
          label="Unschedule"
          onPress={() => {
            onChange("remove");
          }}
          systemImage="trash"
        />
      </Menu>
    </Host>
  );
};

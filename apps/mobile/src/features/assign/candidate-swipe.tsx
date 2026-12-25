import { useRef } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { ColorValue } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import type { SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { useAnimatedReaction } from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import {
  SwipeActionButton,
  SwipeActionContainer,
} from "../../components/swipe-action";
import { colors } from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { scheduleStatusSymbol } from "../../design/status";
import type { ScheduleStatus } from "../../design/status";
import type { AppSymbolName } from "../../design/symbols";

/** How far, in its own widths (about 40% of the row), a lone leading action is dragged to run. */
const FULL_SWIPE_PROGRESS = 1.6;
const styles = StyleSheet.create({
  /** Fills the gap a full swipe opens beyond the lone leading action. */
  backdrop: { position: "absolute", top: 0, bottom: 0, right: 0, width: 1000 },
});

interface SwipeAction {
  key: string;
  title: string;
  symbol: AppSymbolName;
  tint: ColorValue;
  onPress: () => void;
}

const ActionButton = ({
  id,
  action,
  close,
}: {
  id: string;
  action: SwipeAction;
  close: () => void;
}) => (
  <SwipeActionButton
    testID={`assign-swipe-${action.key}-${id}`}
    title={action.title}
    symbol={action.symbol}
    tint={action.tint}
    onPress={() => {
      close();
      action.onPress();
    }}
  />
);

/** The lone leading Add, which runs on a full swipe as Swift's `allowsFullSwipe` does. */
const FullSwipeAction = ({
  id,
  action,
  progress,
  onArm,
  close,
}: {
  id: string;
  action: SwipeAction;
  progress: SharedValue<number>;
  /** Whether releasing now runs the action. */
  onArm: (armed: boolean) => void;
  close: () => void;
}) => {
  useAnimatedReaction(
    () => progress.value >= FULL_SWIPE_PROGRESS,
    (now, before) => {
      if (now !== before) {
        scheduleOnRN(onArm, now);
      }
    }
  );
  return (
    <SwipeActionContainer progress={progress}>
      <View style={[styles.backdrop, { backgroundColor: action.tint }]} />
      <ActionButton id={id} action={action} close={close} />
    </SwipeActionContainer>
  );
};

/**
 * Swift's swipe actions on a candidate: leading Add (full swipe adds), or Confirm and Pending
 * once they're on the slot; trailing Unschedule and Decline.
 */
export const CandidateSwipe = ({
  children,
  id,
  canSchedule,
  canAdd,
  status,
  onAdd,
  onStatus,
  onRemove,
}: {
  children: ReactNode;
  id: string;
  canSchedule: boolean;
  canAdd: boolean;
  status?: ScheduleStatus;
  onAdd: () => void;
  onStatus: (status: ScheduleStatus) => void;
  onRemove: () => void;
}) => {
  const swipe = useRef<SwipeableMethods>(null);
  const armed = useRef(false);
  const close = () => {
    swipe.current?.close();
  };
  const statusAction = (
    next: ScheduleStatus,
    title: string,
    tint: ColorValue
  ): SwipeAction => ({
    key: next === "confirmed" ? "confirm" : next,
    title,
    symbol: scheduleStatusSymbol[next],
    tint,
    onPress: () => {
      onStatus(next);
    },
  });
  const add: SwipeAction = {
    key: "add",
    title: "Add",
    symbol: "addToSchedule",
    tint: colors.statusConfirmed,
    onPress: onAdd,
  };
  const leading =
    status === undefined
      ? []
      : [
          ...(status === "confirmed"
            ? []
            : [statusAction("confirmed", "Confirm", colors.statusConfirmed)]),
          ...(status === "pending"
            ? []
            : [statusAction("pending", "Pending", colors.statusPending)]),
        ];
  const trailing: SwipeAction[] =
    status === undefined
      ? []
      : [
          {
            key: "unschedule",
            title: "Unschedule",
            symbol: "delete",
            tint: colors.destructive,
            onPress: onRemove,
          },
          ...(status === "declined"
            ? []
            : [statusAction("declined", "Decline", colors.statusDeclined)]),
        ];
  const addsOnFullSwipe = status === undefined && canAdd;
  return (
    <ReanimatedSwipeable
      ref={swipe}
      enabled={canSchedule}
      overshootLeft={addsOnFullSwipe}
      overshootRight={false}
      onSwipeableWillOpen={() => {
        if (armed.current) {
          armed.current = false;
          close();
          onAdd();
        }
      }}
      onSwipeableClose={() => {
        armed.current = false;
      }}
      renderLeftActions={(progress) => {
        if (addsOnFullSwipe) {
          return (
            <FullSwipeAction
              id={id}
              action={add}
              progress={progress}
              onArm={(value) => {
                if (value && !armed.current) {
                  playHaptic("selection");
                }
                armed.current = value;
              }}
              close={close}
            />
          );
        }
        return leading.length === 0 ? null : (
          <SwipeActionContainer progress={progress}>
            {leading.map((action) => (
              <ActionButton
                key={action.key}
                id={id}
                action={action}
                close={close}
              />
            ))}
          </SwipeActionContainer>
        );
      }}
      renderRightActions={(progress) =>
        trailing.length === 0 ? null : (
          <SwipeActionContainer progress={progress}>
            {trailing.map((action) => (
              <ActionButton
                key={action.key}
                id={id}
                action={action}
                close={close}
              />
            ))}
          </SwipeActionContainer>
        )
      }
    >
      {children}
    </ReanimatedSwipeable>
  );
};

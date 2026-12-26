import { countSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualSpots } from "@pcobooster/planning-center-models/usual-staffing";
import { useState } from "react";

import { PillButton } from "../../components/pill-button";
import { SwitchRow } from "../../components/switch-row";
import { colors } from "../../design/colors";
import { useClock } from "../../lib/environment";
import { EditorNote, EditorSection, EditorSheet } from "./editor-sheet";
import type { PlanIds } from "./reads";
import {
  leftOutNote,
  spotsLabel,
  spotsOf,
  useOpenSpots,
  useUsualSpots,
} from "./use-usual-spots";

const UsualSpotsSheet = ({
  ids,
  usual,
  onClose,
}: {
  ids: PlanIds;
  usual: UsualSpots;
  onClose: () => void;
}) => {
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(() => new Set());
  const { open, close, isOpening, failed } = useOpenSpots(ids, onClose);
  const failedIds = new Set(failed.map(({ positionId }) => positionId));
  // After a failure only what is left is offered: the rest is on the plan.
  const shown = usual.teams.flatMap((team) => {
    const spots = team.spots.filter(
      ({ positionId }) => failedIds.size === 0 || failedIds.has(positionId)
    );
    return spots.length === 0 ? [] : [{ ...team, spots }];
  });
  const chosen = shown.flatMap(({ spots }) =>
    spots.filter(({ positionId }) => !leftOut.has(positionId))
  );
  const note = leftOutNote(usual);
  const toggle = (positionId: string) => {
    setLeftOut((current) => {
      const next = new Set(current);
      if (!next.delete(positionId)) {
        next.add(positionId);
      }
      return next;
    });
  };
  return (
    <EditorSheet
      title="Usual spots"
      // What is being opened still needs its Undo, so the sheet stays until it is done.
      holdsDismiss={isOpening}
      onClose={() => {
        if (!isOpening) {
          close();
        }
      }}
      actions={[
        {
          title: isOpening
            ? "Opening"
            : `Open ${spotsLabel(countSpots(chosen))}`,
          role: chosen.length === 0 ? "secondary" : "prominent",
          disabled: chosen.length === 0,
          isBusy: isOpening,
          onPress: () => {
            void open(chosen);
          },
          testID: "usual-spots-open",
        },
      ]}
    >
      {note === null ? null : <EditorNote>{note}</EditorNote>}
      {shown.map(({ teamId, teamName, spots }) => (
        <EditorSection key={teamId} title={teamName}>
          {spots.map(({ positionId, positionName, quantity }) => {
            const hasFailed = failedIds.has(positionId);
            const count = quantity === 1 ? undefined : spotsLabel(quantity);
            return (
              <SwitchRow
                key={positionId}
                name={positionName}
                detail={hasFailed ? "Not opened" : count}
                detailColor={hasFailed ? colors.destructive : undefined}
                selected={!leftOut.has(positionId)}
                disabled={isOpening}
                onToggle={() => {
                  toggle(positionId);
                }}
                testID={`usual-spot-${positionId}`}
              />
            );
          })}
        </EditorSection>
      ))}
    </EditorSheet>
  );
};

/** On an upcoming plan with no positions, opens the ones recent plans filled, to review first. */
export const UsualSpotsButton = ({
  ids,
  date,
  wide,
}: {
  ids: PlanIds;
  date: Date | undefined;
  wide: boolean;
}) => {
  const clock = useClock();
  const isUpcoming =
    date !== undefined && date.getTime() > clock.now().getTime();
  const usual = useUsualSpots(ids.serviceTypeId, isUpcoming);
  /** The spots being looked over, kept as they were when the sheet opened. */
  const [review, setReview] = useState<UsualSpots | null>(null);
  const count = countSpots(spotsOf(usual));
  return (
    <>
      {count === 0 ? null : (
        <PillButton
          title={`Open ${count} usual ${count === 1 ? "spot" : "spots"}`}
          symbol="reasonFresh"
          kind="primary"
          wide={wide}
          testID="usual-spots"
          onPress={() => {
            setReview(usual);
          }}
        />
      )}
      {review === null ? null : (
        <UsualSpotsSheet
          ids={ids}
          usual={review}
          onClose={() => {
            setReview(null);
          }}
        />
      )}
    </>
  );
};

import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import { useRef, useState } from "react";
import { Pressable, StyleSheet } from "react-native";

import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { useOfferUndo } from "../../lib/undo";
import { EditorNote, EditorSection, EditorSheet } from "../plan/editor-sheet";
import { ReadStatus } from "../plan/read-status";
import { usePlanWriters } from "../plan/use-plan-writer";
import { SEPARATOR } from "./dashboard";
import { peopleTestIds } from "./routes";
import type { PersonDetail } from "./types";
import type { PersonDetailModel } from "./use-person-detail";
import { useCanSchedule, usePersonOpenings } from "./use-person-openings";
import type { PersonOpening } from "./use-person-openings";

/** Plans whose rosters are read at a time, as on the web. */
const PLANS_AT_A_TIME = 6;

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  row: {
    gap: Spacing.xxs,
    justifyContent: "center",
    minHeight: Metrics.minimumTapTarget,
  },
});

const OpeningRow = ({
  opening: { ids, plan, position },
  onPick,
}: {
  opening: PersonOpening;
  onPick: () => void;
}) => {
  const date = formatPlanDate(plan.sortDate, useOrgTimeZone());
  return (
    <Pressable
      accessibilityLabel={[date, position.name, plan.serviceTypeName].join(
        ", "
      )}
      accessibilityRole="button"
      onPress={onPick}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
      testID={peopleTestIds.opening(ids.planId, position.id)}
    >
      <AppText font="rowTitle">{date}</AppText>
      <AppText color={colors.inkSecondary} font="meta">
        {`${position.name}${SEPARATOR}${plan.serviceTypeName}`}
      </AppText>
    </Pressable>
  );
};

const ScheduleSheet = ({
  person,
  name,
  now,
  onClose,
}: {
  person: PersonDetail["person"];
  name: string;
  now: Date;
  onClose: () => void;
}) => {
  const zone = useOrgTimeZone();
  const writerFor = usePlanWriters();
  const offerUndo = useOfferUndo();
  const [planLimit, setPlanLimit] = useState(PLANS_AT_A_TIME);
  const { openings, isLoading, error, hasMorePlans, retry } = usePersonOpenings(
    person,
    { planLimit, now }
  );
  // The sheet slides away after a pick, so a double tap must not schedule twice.
  const picked = useRef(false);
  const schedule = ({ ids, plan, position, teamName }: PersonOpening) => {
    if (picked.current) {
      return;
    }
    picked.current = true;
    offerUndo(
      `Scheduled for ${formatPlanDate(plan.sortDate, zone)}`,
      writerFor(ids).assignWithUndo(
        {
          id: person.id,
          fullName: name,
          photoThumbnailUrl: person.photoThumbnailUrl,
        },
        position,
        teamName
      )
    );
    onClose();
  };
  return (
    <EditorSheet onClose={onClose} title={`Schedule ${name}`}>
      {openings.length > 0 || isLoading || error !== null ? (
        <EditorSection title="Open positions">
          {openings.map((opening) => (
            <OpeningRow
              key={opening.key}
              onPick={() => {
                schedule(opening);
              }}
              opening={opening}
            />
          ))}
          {isLoading || error !== null ? (
            <ReadStatus error={error} retry={retry} />
          ) : null}
        </EditorSection>
      ) : (
        <EditorNote>No open positions they can fill</EditorNote>
      )}
      {hasMorePlans && !isLoading ? (
        <PillButton
          kind="secondary"
          onPress={() => {
            setPlanLimit(planLimit + PLANS_AT_A_TIME);
          }}
          testID={peopleTestIds.laterPlans}
          title="Check later plans"
        />
      ) : null}
    </EditorSheet>
  );
};

/** Puts someone on a plan with an open position they fill, on a day they are free. */
export const SchedulePersonButton = ({
  model,
  detail,
  name,
}: {
  model: PersonDetailModel;
  detail: PersonDetail;
  name: string;
}) => {
  const canSchedule = useCanSchedule();
  const [open, setOpen] = useState(false);
  return canSchedule ? (
    <>
      <PillButton
        kind="secondary"
        onPress={() => {
          setOpen(true);
        }}
        symbol="addToSchedule"
        testID={peopleTestIds.schedule}
        title="Schedule"
      />
      {open ? (
        <ScheduleSheet
          name={name}
          now={model.now}
          onClose={() => {
            setOpen(false);
          }}
          person={detail.person}
        />
      ) : null}
    </>
  ) : null;
};

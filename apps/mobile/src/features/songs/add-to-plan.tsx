import {
  formatPlanDate,
  formatPlanDetail,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type {
  ServiceType,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { useToasts } from "../../lib/toasts";
import { useOfferUndo } from "../../lib/undo";
import { EditorNote, EditorSection, EditorSheet } from "../plan/editor-sheet";
import { ReadStatus } from "../plan/read-status";
import { planReads } from "../plan/reads";
import { SongFields } from "../plan/runsheet/song-fields";
import { usePlanWriters } from "../plan/use-plan-writer";
import type { SongOpenedIn } from "./detail";
import { firstPick, songOnPlan } from "./song-on-plan";
import type { SongPick } from "./song-on-plan";
import {
  useEditableServiceTypes,
  useUpcomingPlans,
} from "./use-editable-plans";
import type { SongDetailModel } from "./use-song-detail";

const styles = StyleSheet.create({
  button: { alignItems: "flex-start" },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
  },
  pressed: { opacity: 0.6 },
  text: { flex: 1, gap: Spacing.xxs },
});

const PlanRow = ({
  plan,
  hasSong,
  adding,
  disabled,
  onPick,
}: {
  plan: ServicePlanRow;
  hasSong: boolean;
  adding: boolean;
  disabled: boolean;
  onPick: () => void;
}) => {
  const date = formatPlanDate(plan.sortDate, useOrgTimeZone());
  const detail = formatPlanDetail(plan);
  const service =
    detail === null
      ? plan.serviceTypeName
      : `${plan.serviceTypeName} · ${detail}`;
  return (
    <Pressable
      accessibilityLabel={[
        date,
        service,
        ...(hasSong ? ["already on it"] : []),
      ].join(", ")}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPick}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`add-to-plan-${plan.planId}`}
    >
      <View style={styles.text}>
        <AppText font="rowTitle">{date}</AppText>
        <AppText color={colors.inkSecondary} font="meta">
          {hasSong ? `${service} · Already on it` : service}
        </AppText>
      </View>
      {adding ? <ActivityIndicator /> : null}
    </Pressable>
  );
};

const AddToPlanSheet = ({
  options,
  openedIn,
  serviceTypes,
  planned,
  now,
  onClose,
}: {
  options: SongOptionSet;
  openedIn: SongOpenedIn;
  serviceTypes: readonly ServiceType[];
  /** The plans the song is on already. */
  planned: ReadonlySet<string>;
  now: Date;
  onClose: () => void;
}) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const writerFor = usePlanWriters();
  const offerUndo = useOfferUndo();
  const toasts = useToasts();
  const timeZone = useOrgTimeZone();
  const upcoming = useUpcomingPlans(serviceTypes, now);
  const [adding, setAdding] = useState<string | null>(null);
  const [pick, setPick] = useState<SongPick>(() =>
    firstPick(options, openedIn)
  );
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const add = async (plan: ServicePlanRow) => {
    const ids = {
      serviceTypeId: plan.serviceTypeId,
      planId: plan.planId,
      seriesId: plan.seriesId ?? undefined,
    };
    setAdding(plan.planId);
    try {
      // The song joins the plan's items, so they have to be here first.
      await cache.query(planReads.items(context, ids));
    } catch (error) {
      if (open.current) {
        setAdding(null);
        toasts.showError("Couldn’t add the song.", {
          detail:
            error instanceof Error
              ? failureMessage(error)
              : "Something went wrong.",
        });
      }
      return;
    }
    if (!open.current) {
      return;
    }
    const { input, item } = songOnPlan(options, pick);
    offerUndo(
      `Added to ${formatPlanDate(plan.sortDate, timeZone)}`,
      writerFor(ids).addItemWithUndo(input, item)
    );
    onClose();
  };

  return (
    <EditorSheet onClose={onClose} title="Add to plan">
      {options.arrangements.length === 0 ? null : (
        <EditorSection title={options.song.title}>
          <SongFields
            canEdit={adding === null}
            draft={pick}
            onChange={(patch) => {
              setPick({ ...pick, ...patch });
            }}
            options={options}
          />
        </EditorSection>
      )}
      {upcoming.error === null &&
      !upcoming.isPending &&
      upcoming.plans.length === 0 ? (
        <EditorNote>No upcoming plans</EditorNote>
      ) : (
        <EditorSection title="Plans">
          {upcoming.plans.map((plan) => (
            <PlanRow
              adding={adding === plan.planId}
              disabled={adding !== null}
              hasSong={planned.has(plan.planId)}
              key={plan.planId}
              onPick={() => {
                void add(plan);
              }}
              plan={plan}
            />
          ))}
          {upcoming.error !== null ||
          (upcoming.isPending && upcoming.plans.length === 0) ? (
            <ReadStatus error={upcoming.error} retry={upcoming.retry} />
          ) : null}
        </EditorSection>
      )}
    </EditorSheet>
  );
};

/** Puts the song on an upcoming plan, for people who can edit a service type's plans. */
export const AddToPlanButton = ({ model }: { model: SongDetailModel }) => {
  const serviceTypes = useEditableServiceTypes();
  const [open, setOpen] = useState(false);
  const options = model.options.data;
  if (options === undefined || serviceTypes.length === 0) {
    return null;
  }
  return (
    <View style={styles.button}>
      <PillButton
        kind="secondary"
        onPress={() => {
          setOpen(true);
        }}
        symbol="add"
        testID="song-add-to-plan"
        title="Add to plan"
      />
      {open ? (
        <AddToPlanSheet
          now={model.now}
          onClose={() => {
            setOpen(false);
          }}
          openedIn={model.openedIn}
          options={options}
          planned={
            new Set(
              (model.history.data?.entries ?? []).flatMap(({ planId }) =>
                planId === null ? [] : [planId]
              )
            )
          }
          serviceTypes={serviceTypes}
        />
      ) : null}
    </View>
  );
};

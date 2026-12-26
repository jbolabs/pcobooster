import { createPlansInOrder } from "@pcobooster/client/create-plans";
import type { CreatePlansInput } from "@pcobooster/client/create-plans";
import { openSpotsOnPlans } from "@pcobooster/client/open-spots";
import {
  defaultPlanSource,
  repeatPlanDays,
} from "@pcobooster/planning-center-models/new-plan";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { countSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type {
  UsualSpot,
  UsualSpots,
} from "@pcobooster/planning-center-models/usual-staffing";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { BottomActionBar } from "../../components/bottom-action-bar";
import { EdgeFade } from "../../components/edge-fade";
import { EmptyState } from "../../components/empty-state";
import { SurfaceCard } from "../../components/surface-card";
import { SwitchRow } from "../../components/switch-row";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { Spacing } from "../../design/metrics";
import { useToasts } from "../../lib/toasts";
import { rosterAccess } from "../plan/access";
import { ReadStatus } from "../plan/read-status";
import { planHref, planReads } from "../plan/reads";
import { leftOutNote, spotsOf, useUsualSpots } from "../plan/use-usual-spots";
import { PlanFields } from "./plan-fields";
import { newPlanReads } from "./reads";
import { describeSource, planDayLabel, planDaysLabel } from "./source";
import type { PlanSource } from "./source";
import { SourcePicker } from "./source-picker";
import { useEditableServiceTypes } from "./use-editable-service-types";
import { usePlanSources } from "./use-plan-sources";

const styles = StyleSheet.create({
  content: { gap: Spacing.xl, padding: Spacing.lg },
  notes: { gap: Spacing.xs, paddingHorizontal: Spacing.lg },
  root: { backgroundColor: colors.surfaceCanvas, flex: 1 },
  section: { gap: Spacing.sm },
  /** In line with the rows inside the cards. */
  spots: { paddingHorizontal: Spacing.lg * 2 },
});

/** What the person chose; what they leave alone follows the service type and date. */
interface Choices {
  readonly day?: string;
  readonly source?: PlanSource;
  readonly count?: number;
  readonly opensSpots?: boolean;
}

interface CreatePlans extends CreatePlansInput {
  /** Spots to open on each plan once they are all made. */
  readonly spots: readonly UsualSpot[];
}

/**
 * Creates the plans and opens their spots, then reads the service type's plans again: a failed
 * answer can have made one.
 */
const useCreatePlans = () => {
  const context = useProductClient();
  const cache = useQueryClient();
  /** The plan whose spots are being opened, from 1. */
  const [openingOn, setOpeningOn] = useState<number | null>(null);
  const mutation = useMutation({
    mutationFn: async ({ spots, ...input }: CreatePlans) => {
      const result = await createPlansInOrder(context.client, input);
      const unfinished =
        spots.length === 0
          ? []
          : await openSpotsOnPlans(
              context.client,
              {
                serviceTypeId: input.serviceTypeId,
                planIds: result.created.map(({ id }) => id),
                spots,
              },
              setOpeningOn
            );
      return { ...result, unfinished };
    },
    onSettled: (_result, _error, { serviceTypeId }) => {
      setOpeningOn(null);
      for (const queryKey of [
        planReads.plans(context, serviceTypeId).queryKey,
        [context.scope, "catalog.adjacentPlans", serviceTypeId],
        newPlanReads.history(context, serviceTypeId).queryKey,
      ]) {
        void cache.invalidateQueries({ queryKey });
      }
    },
  });
  return { ...mutation, openingOn };
};

/** The spots recent plans filled, for someone who may schedule every team. */
const useOfferedSpots = (serviceTypeId: string): UsualSpots | null => {
  const context = useProductClient();
  const { data: access } = useQuery(planReads.access(context));
  const schedulesEveryTeam =
    access !== undefined &&
    rosterAccess(access, serviceTypeId, false).notice === null;
  return useUsualSpots(serviceTypeId, schedulesEveryTeam);
};

/** Whether the new plans get the spots recent plans filled. */
const UsualSpotsField = ({
  usual,
  selected,
  disabled,
  onToggle,
}: {
  usual: UsualSpots | null;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) => {
  const count = countSpots(spotsOf(usual));
  if (usual === null || count === 0) {
    return null;
  }
  return (
    <View style={styles.spots}>
      <EdgeFade edge="above" />
      <SwitchRow
        name={`Open ${count} usual ${count === 1 ? "spot" : "spots"}`}
        detail={leftOutNote(usual) ?? undefined}
        selected={selected}
        disabled={disabled}
        onToggle={onToggle}
        testID="new-plan-spots"
      />
    </View>
  );
};

const createTitle = (count: number, openingOn: number | null): string => {
  if (openingOn !== null) {
    return count > 1
      ? `Opening spots, ${openingOn} of ${count}`
      : "Opening spots";
  }
  return count > 1 ? `Create ${count} plans` : "Create plan";
};

const copyNote = (day: string | null): string =>
  day === null
    ? "Copies the order and notes, not the people."
    : `Copies the order and notes from ${planDayLabel(day)}, not the people.`;

/** What the choices lead to, under their card. */
const PlanNotes = ({
  days,
  isTaken,
  copiesFrom,
}: {
  /** The days the plans are for. */
  days: readonly string[];
  isTaken: boolean;
  /** The day of the past plan being copied, null for a template, undefined for a blank plan. */
  copiesFrom: string | null | undefined;
}) => {
  const notes = [
    ...(isTaken && days[0] !== undefined
      ? [`There’s already a plan on ${planDayLabel(days[0])}.`]
      : []),
    ...(days.length > 1 ? [planDaysLabel(days)] : []),
    ...(copiesFrom === undefined ? [] : [copyNote(copiesFrom)]),
  ];
  return (
    <View style={styles.notes}>
      {notes.map((note) => (
        <AppText color={colors.inkSecondary} font="meta" key={note}>
          {note}
        </AppText>
      ))}
    </View>
  );
};

const NewPlanHeader = ({
  picksSource = false,
  onBack,
}: {
  /** Whether the list of plans to start from is open. */
  picksSource?: boolean;
  /** Leaves that list. */
  onBack?: () => void;
}) => {
  const router = useRouter();
  return (
    <Stack.Screen
      options={{
        title: picksSource ? "Start from" : "New plan",
        unstable_headerLeftItems: () =>
          picksSource
            ? [
                {
                  type: "button",
                  label: "Back",
                  icon: { type: "sfSymbol", name: "chevron.backward" },
                  onPress: () => {
                    onBack?.();
                  },
                },
              ]
            : [],
        unstable_headerRightItems: () =>
          picksSource
            ? []
            : [
                {
                  type: "button",
                  label: "Close",
                  icon: { type: "sfSymbol", name: "xmark" },
                  onPress: () => {
                    router.back();
                  },
                },
              ],
      }}
    />
  );
};

const NewPlanForm = ({
  serviceTypes,
  initialServiceTypeId,
}: {
  serviceTypes: readonly ServiceType[];
  initialServiceTypeId: string;
}) => {
  const router = useRouter();
  const toasts = useToasts();
  const [serviceTypeId, setServiceTypeId] = useState(initialServiceTypeId);
  const [choices, setChoices] = useState<Choices>({});
  const [picksSource, setPicksSource] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const sources = usePlanSources(serviceTypeId, choices.day);
  const { day, plannedDays } = sources;
  const { mutateAsync, isPending, openingOn } = useCreatePlans();
  const usual = useOfferedSpots(serviceTypeId);
  const { opensSpots = false } = choices;
  const spots = spotsOf(usual);
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const count = choices.count ?? 1;
  const days = repeatPlanDays(plannedDays, day, count);
  const suggested = defaultPlanSource(sources.pastPlans, day, count);
  const suggestedSource: PlanSource =
    suggested === undefined ? null : { kind: "plan", id: suggested.plan.id };
  const source =
    choices.source === undefined ? suggestedSource : choices.source;
  // The suggestion can still change while earlier plans load, so don't create from it yet.
  const ready =
    choices.source !== undefined ||
    (!sources.history.isPending &&
      !sources.templates.isPending &&
      !sources.reachingBack);
  const described = describeSource(source, {
    ...sources,
    templates: sources.templates.data ?? [],
  });
  // One plan is offered its spots on its own lineup, unless it is the last of several.
  const offersSpots = (count > 1 || opensSpots) && spots.length > 0;

  const choose = (choice: Choices) => {
    setFailure(null);
    setChoices((current) => ({ ...current, ...choice }));
  };

  const create = async () => {
    setFailure(null);
    const { created, error, unfinished } = await mutateAsync({
      serviceTypeId,
      dates: days,
      source: source ?? undefined,
      spots: opensSpots ? spots : [],
    });
    const unfinishedIds = new Set(unfinished);
    const unfinishedDays = days.filter((_, index) =>
      unfinishedIds.has(created[index]?.id ?? "")
    );
    if (unfinishedDays.length > 0) {
      toasts.showError(
        created.length === 1
          ? "Couldn’t open every spot."
          : `Couldn’t open every spot on ${planDaysLabel(unfinishedDays)}.`,
        { detail: "Add the rest from Teams." }
      );
    }
    if (error !== null) {
      const failedDay = days[created.length] ?? day;
      const message = `Couldn’t confirm the plan for ${planDayLabel(failedDay)}. ${failureMessage(error)}`;
      if (!isOpen.current) {
        toasts.showError(message);
        return;
      }
      // What is left to create, so trying again doesn't repeat what was made.
      setChoices({
        source,
        day: failedDay,
        count: days.length - created.length,
        opensSpots,
      });
      setFailure(message);
      playHaptic("error");
      return;
    }
    playHaptic("success");
    if (!isOpen.current) {
      return;
    }
    router.back();
    const [first] = created;
    if (first !== undefined && created.length === 1) {
      if (days.length > 1) {
        toasts.showError("Only the first plan was made.", {
          detail: "Give it a time, then create the rest.",
        });
      }
      // Without earlier times to repeat, Planning Center leaves the plan undated.
      router.push(
        planHref(
          { serviceTypeId, planId: first.id },
          first.hasTimes ? "Plan" : "Times"
        )
      );
    }
  };

  return (
    <>
      <NewPlanHeader
        onBack={() => {
          setPicksSource(false);
        }}
        picksSource={picksSource}
      />
      <View accessibilityElementsHidden={picksSource} style={styles.root}>
        <ScrollView
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          style={styles.root}
          testID="new-plan"
        >
          <View style={styles.section}>
            <SurfaceCard>
              <PlanFields
                count={count}
                day={day}
                onCount={(nextCount) => {
                  choose({ count: nextCount });
                }}
                onDay={(nextDay) => {
                  choose({ day: nextDay });
                }}
                onServiceType={(nextId) => {
                  setServiceTypeId(nextId);
                  setChoices({});
                  setFailure(null);
                }}
                onOpenSources={() => {
                  setPicksSource(true);
                }}
                serviceTypeId={serviceTypeId}
                sourceName={ready ? described.name : null}
                serviceTypes={serviceTypes}
              />
            </SurfaceCard>
            <PlanNotes
              copiesFrom={ready && source !== null ? described.day : undefined}
              days={days}
              isTaken={plannedDays.includes(day)}
            />
          </View>
          {sources.history.error === null ? null : (
            <ReadStatus
              error={sources.history.error}
              retry={() => {
                void sources.history.refetch();
              }}
            />
          )}
        </ScrollView>
        {offersSpots ? (
          <UsualSpotsField
            disabled={isPending}
            onToggle={() => {
              setChoices({ ...choices, opensSpots: !opensSpots });
            }}
            selected={opensSpots}
            usual={usual}
          />
        ) : null}
        {failure === null ? null : (
          <View accessibilityRole="alert" style={styles.notes}>
            <AppText color={colors.destructive} font="meta">
              {failure}
            </AppText>
          </View>
        )}
        <BottomActionBar
          fadesContent={failure === null && !offersSpots}
          actions={[
            {
              title: createTitle(count, openingOn),
              onPress: () => {
                void create();
              },
              disabled: !ready,
              isBusy: isPending,
              testID: "new-plan-create",
            },
          ]}
        />
      </View>
      {/* Over the form, not instead of it: its fields have no height until they are laid out again. */}
      {picksSource ? (
        <View style={StyleSheet.absoluteFill}>
          <SourcePicker
            onSelect={(nextSource) => {
              choose({ source: nextSource });
              setPicksSource(false);
            }}
            selected={ready ? source : undefined}
            sources={sources}
          />
        </View>
      ) : null}
    </>
  );
};

/**
 * Starts a plan from a past one, a template, or nothing, then opens it. The choices are the
 * web's New plan dialog's.
 */
export const NewPlanSheet = () => {
  const { serviceTypeId } = useLocalSearchParams<{ serviceTypeId?: string }>();
  const context = useProductClient();
  const serviceTypes = useQuery(planReads.serviceTypes(context));
  const access = useQuery(planReads.access(context));
  const editable = useEditableServiceTypes(serviceTypes.data ?? []);
  const initial =
    editable.find(({ id }) => id === serviceTypeId) ?? editable[0];
  const error = serviceTypes.error ?? access.error;
  const isLoading =
    serviceTypes.data === undefined || access.data === undefined;
  return (
    <View collapsable={false} style={styles.root}>
      {initial === undefined ? (
        <View style={styles.content}>
          <NewPlanHeader />
          {isLoading ? (
            <ReadStatus
              error={error}
              retry={() => {
                void serviceTypes.refetch();
                void access.refetch();
              }}
            />
          ) : (
            <EmptyState
              artwork="services"
              description="Adding a plan needs Editor access in Planning Center."
              title="View only"
            />
          )}
        </View>
      ) : (
        <NewPlanForm
          initialServiceTypeId={initial.id}
          key={initial.id}
          serviceTypes={editable}
        />
      )}
    </View>
  );
};

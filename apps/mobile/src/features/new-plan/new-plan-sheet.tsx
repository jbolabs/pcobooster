import { DatePicker, Host, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  datePickerStyle,
  environment,
  labelsHidden,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { createPlansInOrder } from "@pcobooster/client/create-plans";
import type { CreatePlansInput } from "@pcobooster/client/create-plans";
import { openSpotsOnPlans } from "@pcobooster/client/open-spots";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  churchOccasion,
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
import {
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { initialWindowMetrics } from "react-native-safe-area-context";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { BottomActionBar } from "../../components/bottom-action-bar";
import { EdgeFade } from "../../components/edge-fade";
import { EmptyState } from "../../components/empty-state";
import { FieldRow, MenuRow } from "../../components/menu-row";
import { SurfaceCard } from "../../components/surface-card";
import { SwitchRow } from "../../components/switch-row";
import { AppText } from "../../design/app-text";
import {
  colors,
  resolvedTokenColor,
  useColorVariant,
} from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { Radius, Spacing } from "../../design/metrics";
import { useToasts } from "../../lib/toasts";
import { rosterAccess } from "../plan/access";
import { ReadStatus } from "../plan/read-status";
import { planHref, planReads } from "../plan/reads";
import { leftOutNote, spotsOf, useUsualSpots } from "../plan/use-usual-spots";
import { newPlanReads } from "./reads";
import { planDayLabel, planDaysLabel } from "./source";
import type { PlanSource } from "./source";
import { SourceList } from "./source-list";
import { useEditableServiceTypes } from "./use-editable-service-types";
import { usePlanSources } from "./use-plan-sources";

const PLAN_COUNTS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** A full-height sheet starts below the status bar; the keyboard is measured from the screen's top. */
const SHEET_TOP = initialWindowMetrics?.insets.top ?? 0;

const styles = StyleSheet.create({
  content: { gap: Spacing.xl, padding: Spacing.lg },
  notes: { gap: Spacing.xs, paddingHorizontal: Spacing.lg },
  root: { backgroundColor: colors.surfaceCanvas, flex: 1 },
  search: {
    backgroundColor: colors.surfaceSecondary,
    borderCurve: "continuous",
    borderRadius: Radius.control,
    color: colors.ink,
    fontSize: 17,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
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

const PlanFields = ({
  serviceTypes,
  serviceTypeId,
  day,
  count,
  onServiceType,
  onDay,
  onCount,
}: {
  serviceTypes: readonly ServiceType[];
  serviceTypeId: string;
  day: string;
  count: number;
  onServiceType: (serviceTypeId: string) => void;
  onDay: (day: string) => void;
  onCount: (count: number) => void;
}) => {
  const variant = useColorVariant();
  return (
    <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
      <VStack
        modifiers={[tint(resolvedTokenColor("ink", variant))]}
        spacing={Spacing.md}
      >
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
      </VStack>
    </Host>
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
  const [searchValue, setSearchValue] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const search = searchValue.trim();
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
  // A search hides the suggestions, so nothing is chosen until the person picks a match.
  const source =
    choices.source === undefined && search === ""
      ? suggestedSource
      : choices.source;
  // The suggestion can still change while earlier plans load, so don't create from it yet.
  const ready =
    !sources.history.isPending &&
    !sources.templates.isPending &&
    (choices.source !== undefined || !sources.reachingBack) &&
    source !== undefined;

  const choose = (choice: Choices) => {
    setFailure(null);
    setChoices((current) => ({ ...current, ...choice }));
  };

  const create = async () => {
    if (source === undefined) {
      return;
    }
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
      {/* The list's own keyboard insets jump it under the header while results are tapped. */}
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={SHEET_TOP}
        style={styles.root}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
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
                  setSearchValue("");
                  setFailure(null);
                }}
                serviceTypeId={serviceTypeId}
                serviceTypes={serviceTypes}
              />
            </SurfaceCard>
            <View style={styles.notes}>
              {plannedDays.includes(day) ? (
                <AppText color={colors.inkSecondary} font="meta">
                  There’s already a plan on {planDayLabel(day)}.
                </AppText>
              ) : null}
              {count > 1 ? (
                <AppText color={colors.inkSecondary} font="meta">
                  {planDaysLabel(days)}
                </AppText>
              ) : null}
              {source === null ? null : (
                <AppText color={colors.inkSecondary} font="meta">
                  Copies the order and notes. No one is scheduled.
                </AppText>
              )}
            </View>
          </View>
          <TextInput
            accessibilityLabel="Search templates and plans to start from"
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            onChangeText={(value) => {
              setSearchValue(value);
              if (value.trim() !== "") {
                setChoices(({ source: _source, ...others }) => others);
              }
            }}
            placeholder="Start from…"
            placeholderTextColor={colors.inkTertiary}
            returnKeyType="search"
            style={styles.search}
            testID="new-plan-search"
            value={searchValue}
          />
          <SourceList
            onSelect={(nextSource) => {
              // The keyboard covers the Create button.
              Keyboard.dismiss();
              choose({ source: nextSource });
            }}
            search={search}
            selected={source}
            sources={sources}
          />
        </ScrollView>
      </KeyboardAvoidingView>
      <UsualSpotsField
        disabled={isPending}
        onToggle={() => {
          setChoices({ ...choices, opensSpots: !opensSpots });
        }}
        selected={opensSpots}
        usual={usual}
      />
      {failure === null ? null : (
        <View accessibilityRole="alert" style={styles.notes}>
          <AppText color={colors.destructive} font="meta">
            {failure}
          </AppText>
        </View>
      )}
      <BottomActionBar
        fadesContent={failure === null && spots.length === 0}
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
    </>
  );
};

/**
 * Starts a plan from a past one, a template, or nothing, then opens it. The choices are the
 * web's New plan dialog's.
 */
export const NewPlanSheet = () => {
  const router = useRouter();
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
      <Stack.Screen
        options={{
          title: "New plan",
          unstable_headerRightItems: () => [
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
      {initial === undefined ? (
        <View style={styles.content}>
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

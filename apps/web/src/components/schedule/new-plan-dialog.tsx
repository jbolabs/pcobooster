import { failureMessage } from "@pcobooster/client/product-client";
import {
  churchOccasion,
  defaultPlanSource,
  repeatPlanDays,
} from "@pcobooster/planning-center-models/new-plan";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { countSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualSpots } from "@pcobooster/planning-center-models/usual-staffing";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { toast } from "sonner";

import { NewPlanSourceField } from "@/components/schedule/new-plan-source-field";
import type { PlanSource } from "@/components/schedule/new-plan-source-field";
import { DatePickerField } from "@/components/schedule/plan-time-form-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useCreatePlans, useTakeBackPlans } from "@/hooks/use-create-plans";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { useEarlierPlans, usePlanTemplates } from "@/hooks/use-plan-sources";
import { useUsualSpots } from "@/hooks/use-usual-spots";
import { listNames } from "@/lib/list-names";
import { planDayLabel, planDaysLabel } from "@/lib/plan-day-label";
import { planSlotLink, planWorkspaceLink } from "@/lib/schedule-navigation";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";

const PLAN_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

const spotsOf = (usual: UsualSpots | null) =>
  usual?.teams.flatMap(({ spots }) => spots) ?? [];

/** How many plans to make at once, set beside the first one's date. */
const PlanCountField = ({
  id,
  count,
  onChange,
}: {
  id: string;
  count: number;
  onChange: (count: number) => void;
}) => (
  <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
    <FieldLabel htmlFor={id}>How many plans</FieldLabel>
    <NativeSelect
      id={id}
      value={String(count)}
      onChange={(event) => {
        onChange(Number(event.target.value));
      }}
    >
      {PLAN_COUNTS.map((option) => (
        <NativeSelectOption key={option} value={String(option)}>
          {option}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  </div>
);

/** Whether the new plans get the spots recent plans filled. */
const UsualSpotsField = ({
  id,
  usual,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  usual: UsualSpots | null;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) => {
  const count = countSpots(spotsOf(usual));
  if (usual === null || count === 0) {
    return null;
  }
  return (
    <label
      htmlFor={id}
      className="flex items-center gap-3 text-sm pointer-coarse:min-h-11"
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
      <span>
        Open {count} usual {count === 1 ? "spot" : "spots"}
        {usual.splitTeamNames.length === 0 ? null : (
          <span className="text-muted-foreground">
            , not {listNames(usual.splitTeamNames)}
          </span>
        )}
      </span>
    </label>
  );
};

/** The plans are made either way, so what is missing is said once and left to Lineup. */
const sayUnfinished = (unfinishedDays: readonly string[], total: number) => {
  if (unfinishedDays.length > 0) {
    toast.error(
      total === 1
        ? "Couldn’t open every spot. Add the rest from Lineup."
        : `Created ${total} plans. Couldn’t open every spot on ${planDaysLabel(unfinishedDays)}. Add the rest from Lineup.`
    );
  }
};

const undoButton = (handleUndo: () => void) => ({
  duration: REMOVAL_UNDO_WINDOW_MS,
  action: { label: "Undo", onClick: handleUndo },
});

const createLabel = (count: number, openingOn: number | null): string => {
  if (openingOn !== null) {
    return count > 1
      ? `Opening spots, ${openingOn} of ${count}`
      : "Opening spots";
  }
  return count > 1 ? `Create ${count} plans` : "Create plan";
};

/** What the person chose; what they leave alone follows the service type and date. */
interface Choices {
  readonly day?: string;
  readonly source?: PlanSource;
  /** How many plans to make, on the days that follow. */
  readonly count?: number;
}

const NewPlanForm = ({
  serviceTypes,
  initialServiceTypeId,
  onClose,
}: {
  serviceTypes: readonly ServiceType[];
  initialServiceTypeId: string;
  onClose: () => void;
}) => {
  const id = useId();
  const navigate = useNavigate();
  const [serviceTypeId, setServiceTypeId] = useState(initialServiceTypeId);
  const [choices, setChoices] = useState<Choices>({});
  const [dateOpen, setDateOpen] = useState(false);
  const earlier = useEarlierPlans(serviceTypeId, choices.day);
  const { history, pastPlans, plannedDays, day, reachingBack } = earlier;
  const templates = usePlanTemplates(serviceTypeId);
  const createPlans = useCreatePlans();
  const takeBack = useTakeBackPlans();
  const usual = useUsualSpots(serviceTypeId, true);
  const [opensSpots, setOpensSpots] = useState(false);
  const createPlansOnce = useMutateOnce(createPlans);
  const count = choices.count ?? 1;
  const days = repeatPlanDays(plannedDays, day, count);
  const dayTaken = plannedDays.includes(day);

  const suggested = defaultPlanSource(pastPlans, day, count);
  const source: PlanSource =
    choices.source ??
    (suggested === undefined
      ? { kind: "blank" }
      : { kind: "plan", id: suggested.plan.id });
  // The suggestion can still change while earlier plans load, so don't create from it yet.
  const ready =
    choices.source !== undefined ||
    (!history.isPending && !templates.isPending && !reachingBack);

  const submit = () => {
    if (!ready) {
      return;
    }
    createPlansOnce(
      {
        serviceTypeId,
        dates: days,
        source: source.kind === "blank" ? undefined : source,
        spots: opensSpots ? spotsOf(usual) : [],
      },
      {
        onSuccess: ({ created, error, unfinished }) => {
          const unfinishedIds = new Set(unfinished);
          sayUnfinished(
            days.filter((_, index) =>
              unfinishedIds.has(created[index]?.id ?? "")
            ),
            created.length
          );
          if (error !== null) {
            const failedDay = days[created.length] ?? day;
            // What is left to create, so trying again doesn't repeat what was made.
            setChoices({
              source,
              day: failedDay,
              count: days.length - created.length,
            });
            toast.error(
              failureMessage(
                error,
                `Planning Center didn’t confirm the plan for ${planDayLabel(failedDay)}. Check that date before trying again.`
              )
            );
            return;
          }
          onClose();
          const [first] = created;
          if (first === undefined) {
            return;
          }
          const undoable = undoButton(() => {
            void takeBack(
              serviceTypeId,
              created.map(({ id: planId }, index) => ({
                id: planId,
                day: days[index] ?? day,
              }))
            );
          });
          if (unfinished.length === 0 && first.hasTimes) {
            // Said on its own, so it doesn't cover what is missing.
            toast(
              created.length > 1
                ? `Created ${created.length} plans`
                : `Created ${planDayLabel(day)}`,
              undoable
            );
          }
          if (created.length > 1) {
            return;
          }
          if (first.hasTimes) {
            void navigate(planWorkspaceLink(serviceTypeId, first.id, "plan"));
            return;
          }
          // Without earlier times to repeat, Planning Center leaves the plan undated.
          toast.info(
            days.length > 1
              ? "Only the first plan was made. Give it a time, then create the rest."
              : "Add a time to put this plan on the calendar.",
            undoable
          );
          void navigate(
            planSlotLink({
              serviceTypeId,
              planId: first.id,
              view: "times",
              teamId: null,
              positionId: null,
            })
          );
        },
      }
    );
  };

  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>New plan</ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4">
        {serviceTypes.length > 1 ? (
          <Field>
            <FieldLabel htmlFor={`${id}-service`}>Service</FieldLabel>
            <NativeSelect
              id={`${id}-service`}
              className="w-full"
              value={serviceTypeId}
              onChange={(event) => {
                setServiceTypeId(event.target.value);
                setChoices({});
              }}
            >
              {serviceTypes.map((serviceType) => (
                <NativeSelectOption key={serviceType.id} value={serviceType.id}>
                  {serviceType.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        ) : null}
        <DatePickerField
          id={`${id}-date`}
          label={churchOccasion(day) ?? "Date"}
          value={day}
          more={count - 1}
          open={dateOpen}
          onOpenChange={setDateOpen}
          onChange={(nextDay) => {
            setChoices((current) => ({ ...current, day: nextDay }));
          }}
        >
          <PlanCountField
            id={`${id}-count`}
            count={count}
            onChange={(nextCount) => {
              setChoices((current) => ({ ...current, count: nextCount }));
            }}
          />
        </DatePickerField>
        {dayTaken ? (
          <output className="text-muted-foreground -mt-2 text-sm">
            There’s already a plan on {planDayLabel(day)}.
          </output>
        ) : null}
        {count > 1 ? (
          <output className="text-muted-foreground -mt-2 text-sm">
            {planDaysLabel(days)}
          </output>
        ) : null}
        <NewPlanSourceField
          id={`${id}-source`}
          day={day}
          earlier={earlier}
          templates={templates}
          source={source}
          settled={ready}
          onSelect={(nextSource) => {
            setChoices((current) => ({ ...current, source: nextSource }));
          }}
        />
        {/* One plan is offered its spots on its Lineup, unless it is the last of several. */}
        {count > 1 || opensSpots ? (
          <UsualSpotsField
            id={`${id}-spots`}
            usual={usual}
            checked={opensSpots}
            disabled={createPlans.isPending}
            onChange={setOpensSpots}
          />
        ) : null}
      </div>
      <ResponsiveDialogFooter>
        <Button type="submit" disabled={!ready || createPlans.isPending}>
          {createPlans.isPending ? <Spinner /> : null}
          {createLabel(count, createPlans.openingOn)}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};

/** Starts a plan from a past one, a template, or nothing, then opens it. */
export const NewPlanDialog = ({
  open,
  onOpenChange,
  serviceTypes,
  initialServiceTypeId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The service types the person can add plans to. */
  serviceTypes: readonly ServiceType[];
  initialServiceTypeId: string;
}) => (
  <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
    <ResponsiveDialogContent desktopClassName="sm:max-w-lg">
      {open ? (
        <NewPlanForm
          serviceTypes={serviceTypes}
          initialServiceTypeId={initialServiceTypeId}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      ) : null}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);

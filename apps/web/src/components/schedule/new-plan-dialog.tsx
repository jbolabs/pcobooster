import { failureMessage } from "@pcobooster/client/product-client";
import type { PlanTemplate } from "@pcobooster/contracts/http/catalog";
import {
  addCalendarDaysToDayKey,
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import {
  churchOccasion,
  datePlans,
  matchesPlanSearch,
  nextPlanDay,
  suggestPlanSources,
} from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import { formatPlanDetail } from "@pcobooster/planning-center-models/service-plans";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useNavigate } from "@tanstack/react-router";
import { Check, Search } from "lucide-react";
import { useDeferredValue, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import { DatePickerField } from "@/components/schedule/plan-time-form-fields";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Item } from "@/components/ui/item";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { selectionPickerSectionTitleClass } from "@/components/ui/selection-picker-styles";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useCreatePlan } from "@/hooks/use-create-plan";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanHistory, usePlanTemplates } from "@/hooks/use-plan-sources";
import { currentDate } from "@/lib/clock";
import { planSlotLink, planWorkspaceLink } from "@/lib/schedule-navigation";

/** Easter moves by up to five weeks, so last year's can be this many days back. */
const OCCASION_REACH_DAYS = 400;

type PlanSource =
  | { readonly kind: "plan" | "template"; readonly id: string }
  | { readonly kind: "blank" };

const BLANK: PlanSource = { kind: "blank" };

const sameSource = (left: PlanSource, right: PlanSource): boolean =>
  left.kind === "blank" || right.kind === "blank"
    ? left.kind === right.kind
    : left.kind === right.kind && left.id === right.id;

/** "Apr 5, 2026" for a calendar day. */
const dayLabel = (day: string): string =>
  formatCalendarDateLabel(new Date(`${day}T12:00:00Z`), "UTC", "monthDayYear");

/** What the plan was called, or the occasion it fell on. */
const planLabel = ({ plan, day }: DatedPlan): string | undefined =>
  formatPlanDetail({
    planTitle: plan.title,
    seriesTitle: plan.seriesTitle ?? null,
  }) ??
  churchOccasion(day) ??
  undefined;

const SourceRow = ({
  title,
  subtitle,
  detail,
  selected,
  onSelect,
}: {
  title: string;
  subtitle?: string;
  detail?: string;
  selected: boolean;
  onSelect: () => void;
}) => (
  <li>
    <Item
      size="xs"
      variant={selected ? "selected" : "default"}
      render={
        <button
          type="button"
          aria-label={[title, subtitle, detail]
            .filter((part) => part !== undefined)
            .join(", ")}
          aria-pressed={selected}
        />
      }
      onClick={onSelect}
    >
      <span className="min-w-0 flex-1 truncate">
        {title}
        {subtitle === undefined ? null : (
          <span className="text-muted-foreground ml-2 font-normal">
            {subtitle}
          </span>
        )}
      </span>
      {detail === undefined ? null : (
        <span className="text-muted-foreground shrink-0 font-normal tabular-nums">
          {detail}
        </span>
      )}
      <Check
        aria-hidden
        className={selected ? "size-4 shrink-0" : "size-4 shrink-0 opacity-0"}
      />
    </Item>
  </li>
);

const SourceGroup = ({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) => (
  <section aria-label={heading} className="flex flex-col gap-1">
    <h3 className={`${selectionPickerSectionTitleClass} px-3`}>{heading}</h3>
    <ul className="flex flex-col">{children}</ul>
  </section>
);

const SourcesSkeleton = () => (
  <div className="flex flex-col gap-4 px-3 py-2" aria-busy>
    <Skeleton variant="text" className="h-3.5 w-3/5" />
    <Skeleton variant="text" className="h-3.5 w-2/5" />
    <Skeleton variant="text" className="h-3.5 w-1/2" />
  </div>
);

const SourceList = ({
  day,
  plans,
  pastPlans,
  templates,
  search,
  selected,
  onSelect,
}: {
  day: string;
  plans: readonly DatedPlan[];
  pastPlans: readonly DatedPlan[];
  templates: readonly PlanTemplate[];
  search: string;
  selected: PlanSource | null;
  onSelect: (source: PlanSource) => void;
}) => {
  const searching = search !== "";
  const suggestions = searching ? [] : suggestPlanSources(pastPlans, day);
  const suggestedIds = new Set(suggestions.map(({ plan }) => plan.id));
  const shownTemplates = templates.filter(({ name }) =>
    name.toLowerCase().includes(search.toLowerCase())
  );
  const shownPlans = plans.filter(
    (dated) =>
      !suggestedIds.has(dated.plan.id) &&
      (!searching || matchesPlanSearch(dated, search))
  );
  const rowProps = (source: PlanSource) => ({
    selected: selected !== null && sameSource(source, selected),
    onSelect: () => {
      onSelect(source);
    },
  });

  return (
    <>
      {searching ? null : (
        <SourceGroup heading="Suggested">
          {suggestions.map(({ reason, ...dated }) => (
            <SourceRow
              key={dated.plan.id}
              title={reason}
              subtitle={planLabel(dated)}
              detail={dayLabel(dated.day)}
              {...rowProps({ kind: "plan", id: dated.plan.id })}
            />
          ))}
          <SourceRow title="Blank plan" {...rowProps(BLANK)} />
        </SourceGroup>
      )}
      {shownTemplates.length === 0 ? null : (
        <SourceGroup heading="Templates">
          {shownTemplates.map(({ id, name }) => (
            <SourceRow
              key={id}
              title={name}
              {...rowProps({ kind: "template", id })}
            />
          ))}
        </SourceGroup>
      )}
      {shownPlans.length === 0 ? null : (
        <SourceGroup heading="Plans">
          {shownPlans.map((dated) => (
            <SourceRow
              key={dated.plan.id}
              title={planLabel(dated) ?? "Untitled"}
              detail={dayLabel(dated.day)}
              {...rowProps({ kind: "plan", id: dated.plan.id })}
            />
          ))}
        </SourceGroup>
      )}
      {searching && shownTemplates.length + shownPlans.length === 0 ? (
        <p className="text-muted-foreground px-3 py-6 text-center">
          No matches
        </p>
      ) : null}
    </>
  );
};

const SourceSearch = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) => (
  <InputGroup>
    <InputGroupAddon>
      <Search />
    </InputGroupAddon>
    <InputGroupInput
      enterKeyHint="search"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      value={value}
      placeholder="Start from…"
      aria-label="Search templates and plans to start from"
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onKeyDown={(event) => {
        // Enter ends a search; it must not create the plan.
        if (event.key === "Enter") {
          event.preventDefault();
        }
      }}
    />
  </InputGroup>
);

/**
 * What a plan can start from, and the day it is for (the next open one until one is chosen).
 * Earlier plans keep loading until last year's service for that day would be among them.
 */
const usePlanSources = (serviceTypeId: string, chosenDay?: string) => {
  const orgTimeZone = useOrganizationTimeZone();
  const history = usePlanHistory(serviceTypeId);
  const templates = usePlanTemplates(serviceTypeId);

  const today = formatCalendarDayInTimeZone(currentDate(), orgTimeZone);
  const plans = datePlans(
    history.data?.pages.flatMap((page) => page.plans) ?? [],
    orgTimeZone
  );
  const plannedDays = plans.map((dated) => dated.day);
  const day = chosenDay ?? nextPlanDay(plannedDays, today);

  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = history;
  const oldestDay = plannedDays.at(-1);
  const lastYearMissing =
    hasNextPage &&
    !isError &&
    oldestDay !== undefined &&
    oldestDay > addCalendarDaysToDayKey(day, -OCCASION_REACH_DAYS);
  useEffect(() => {
    if (lastYearMissing && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [fetchNextPage, isFetchingNextPage, lastYearMissing]);

  return {
    history,
    templates,
    plans,
    pastPlans: plans.filter((dated) => dated.day <= today),
    day,
    dayTaken: plannedDays.includes(day),
    reachingBack: lastYearMissing,
  };
};

/** What the person chose; what they leave alone follows the service type and date. */
interface Choices {
  readonly day?: string;
  readonly source?: PlanSource;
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
  const [searchValue, setSearchValue] = useState("");
  const search = useDeferredValue(searchValue).trim();
  const { history, templates, plans, pastPlans, day, reachingBack, dayTaken } =
    usePlanSources(serviceTypeId, choices.day);
  const createPlan = useCreatePlan();

  const [suggested] = suggestPlanSources(pastPlans, day);
  const suggestedSource: PlanSource =
    suggested === undefined ? BLANK : { kind: "plan", id: suggested.plan.id };
  // A search hides the suggestions, so nothing is chosen until the person picks a match.
  const source =
    choices.source ?? (searchValue.trim() === "" ? suggestedSource : null);
  const loading = history.isPending || templates.isPending;
  // The suggestion can still change while earlier plans load, so don't create from it yet.
  const ready =
    !loading &&
    (choices.source !== undefined || !reachingBack) &&
    source !== null;

  const submit = () => {
    if (!ready || createPlan.isPending) {
      return;
    }
    createPlan.mutate(
      {
        serviceTypeId,
        date: day,
        source: source.kind === "blank" ? undefined : source,
      },
      {
        onSuccess: (created) => {
          onClose();
          if (created.hasTimes) {
            void navigate(planWorkspaceLink(serviceTypeId, created.id));
            return;
          }
          // Without earlier times to repeat, Planning Center leaves the plan undated.
          toast.info("Add a time to put this plan on the calendar.");
          void navigate(
            planSlotLink({
              serviceTypeId,
              planId: created.id,
              view: "times",
              teamId: null,
              positionId: null,
            })
          );
        },
        onError: (error) => {
          toast.error(
            failureMessage(
              error,
              "Planning Center didn’t confirm the new plan. Check the date before trying again."
            )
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
      <ResponsiveDialogHeader className="text-left">
        <ResponsiveDialogTitle>New plan</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          Copies the order and notes. No one is scheduled.
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 max-md:px-4">
        <div className="grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)] gap-3">
          <Field>
            <FieldLabel htmlFor={`${id}-service`}>Service</FieldLabel>
            <NativeSelect
              id={`${id}-service`}
              className="w-full"
              value={serviceTypeId}
              onChange={(event) => {
                setServiceTypeId(event.target.value);
                setChoices({});
                setSearchValue("");
              }}
            >
              {serviceTypes.map((serviceType) => (
                <NativeSelectOption key={serviceType.id} value={serviceType.id}>
                  {serviceType.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <DatePickerField
            id={`${id}-date`}
            label={churchOccasion(day) ?? "Date"}
            value={day}
            open={dateOpen}
            onOpenChange={setDateOpen}
            onChange={(nextDay) => {
              setChoices((current) => ({ ...current, day: nextDay }));
            }}
          />
        </div>
        {dayTaken ? (
          <output className="text-muted-foreground -mt-2 text-sm">
            There’s already a plan on {dayLabel(day)}.
          </output>
        ) : null}
        <SourceSearch
          value={searchValue}
          onChange={(value) => {
            setSearchValue(value);
            if (value.trim() !== "") {
              setChoices(({ day: chosenDay }) => ({ day: chosenDay }));
            }
          }}
        />
        <div className="-mx-3 flex h-72 flex-col gap-4 overflow-y-auto overscroll-contain max-md:h-[40svh]">
          <QueryDataBoundary
            title="Couldn't load earlier plans"
            query={history}
          >
            {null}
          </QueryDataBoundary>
          <QueryDataBoundary title="Couldn't load templates" query={templates}>
            {null}
          </QueryDataBoundary>
          {loading ? (
            <SourcesSkeleton />
          ) : (
            <SourceList
              day={day}
              plans={plans}
              pastPlans={pastPlans}
              templates={templates.data ?? []}
              search={search}
              selected={source}
              onSelect={(nextSource) => {
                setChoices((current) => ({ ...current, source: nextSource }));
              }}
            />
          )}
          {history.hasNextPage ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-center"
              disabled={history.isFetchingNextPage}
              onClick={() => {
                void history.fetchNextPage();
              }}
            >
              {history.isFetchingNextPage
                ? "Loading plans…"
                : "Load earlier plans"}
            </Button>
          ) : null}
        </div>
      </div>
      <ResponsiveDialogFooter>
        <Button type="submit" disabled={!ready || createPlan.isPending}>
          {createPlan.isPending ? <Spinner /> : null}
          Create plan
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

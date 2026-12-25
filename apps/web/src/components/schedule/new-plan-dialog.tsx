import { failureMessage } from "@pcobooster/client/product-client";
import type { PlanTemplate } from "@pcobooster/contracts/http/catalog";
import {
  churchOccasion,
  matchesPlanSearch,
  repeatPlanDays,
  suggestPlanSources,
} from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import { formatPlanDetail } from "@pcobooster/planning-center-models/service-plans";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useNavigate } from "@tanstack/react-router";
import { Check, Search } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { NoResultsNotice } from "@/components/no-results-notice";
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
import { useCreatePlans } from "@/hooks/use-create-plans";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { useEarlierPlans, usePlanTemplates } from "@/hooks/use-plan-sources";
import { planDayLabel, planDaysLabel } from "@/lib/plan-day-label";
import { planSlotLink, planWorkspaceLink } from "@/lib/schedule-navigation";

const PLAN_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

type PlanSource =
  | { readonly kind: "plan" | "template"; readonly id: string }
  | { readonly kind: "blank" };

const BLANK: PlanSource = { kind: "blank" };

const sameSource = (left: PlanSource, right: PlanSource): boolean =>
  left.kind === "blank" || right.kind === "blank"
    ? left.kind === right.kind
    : left.kind === right.kind && left.id === right.id;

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
              detail={planDayLabel(dated.day)}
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
              detail={planDayLabel(dated.day)}
              {...rowProps({ kind: "plan", id: dated.plan.id })}
            />
          ))}
        </SourceGroup>
      )}
      {searching && shownTemplates.length + shownPlans.length === 0 ? (
        <p className="text-muted-foreground px-3 py-6 text-center">
          No matches
          <NoResultsNotice />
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
  const [searchValue, setSearchValue] = useState("");
  const search = useDeferredValue(searchValue).trim();
  const { history, plans, pastPlans, plannedDays, day, reachingBack } =
    useEarlierPlans(serviceTypeId, choices.day);
  const templates = usePlanTemplates(serviceTypeId);
  const createPlans = useCreatePlans();
  const createPlansOnce = useMutateOnce(createPlans);
  const count = choices.count ?? 1;
  const days = repeatPlanDays(plannedDays, day, count);
  const dayTaken = plannedDays.includes(day);

  // The occasion fits only the first of several dates, so those start from the most recent plan.
  const suggested = suggestPlanSources(pastPlans, day).at(count > 1 ? -1 : 0);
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
    if (!ready) {
      return;
    }
    createPlansOnce(
      {
        serviceTypeId,
        dates: days,
        source: source.kind === "blank" ? undefined : source,
      },
      {
        onSuccess: ({ created, error }) => {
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
          if (created.length > 1) {
            toast(`Created ${created.length} plans`);
            return;
          }
          if (first.hasTimes) {
            void navigate(planWorkspaceLink(serviceTypeId, first.id));
            return;
          }
          // Without earlier times to repeat, Planning Center leaves the plan undated.
          toast.info("Add a time to put this plan on the calendar.");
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
        <ResponsiveDialogDescription>
          Copies the order and notes. No one is scheduled.
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 max-md:px-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,3fr)]">
          <Field className="max-md:col-span-2">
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
          <Field>
            <FieldLabel htmlFor={`${id}-count`}>How many</FieldLabel>
            <NativeSelect
              id={`${id}-count`}
              className="w-full"
              value={String(count)}
              onChange={(event) => {
                const nextCount = Number(event.target.value);
                setChoices((current) => ({ ...current, count: nextCount }));
              }}
            >
              {PLAN_COUNTS.map((option) => (
                <NativeSelectOption key={option} value={String(option)}>
                  {option}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>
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
        <SourceSearch
          value={searchValue}
          onChange={(value) => {
            setSearchValue(value);
            if (value.trim() !== "") {
              setChoices(({ source: _source, ...others }) => others);
            }
          }}
        />
        <div className="-mx-3 flex h-72 flex-col gap-4 overflow-y-auto overscroll-contain max-md:h-[32svh]">
          <QueryDataBoundary
            title="Couldn't load earlier plans"
            query={history}
            className="px-3"
          >
            {null}
          </QueryDataBoundary>
          <QueryDataBoundary
            title="Couldn't load templates"
            query={templates}
            className="px-3"
          >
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
        <Button type="submit" disabled={!ready || createPlans.isPending}>
          {createPlans.isPending ? <Spinner /> : null}
          {count > 1 ? `Create ${count} plans` : "Create plan"}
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

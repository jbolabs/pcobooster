import type { PlanTemplate } from "@pcobooster/contracts/http/catalog";
import {
  datedPlanLabel,
  matchesPlanSearch,
  suggestPlanSources,
} from "@pcobooster/planning-center-models/new-plan";
import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import { Check, ChevronsUpDown, Search } from "@pcobooster/ui/icons";
import { useDeferredValue, useState } from "react";
import type { ReactNode } from "react";

import { NoResultsNotice } from "@/components/no-results-notice";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { selectionPickerSectionTitleClass } from "@/components/ui/selection-picker-styles";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  useEarlierPlans,
  usePlanTemplates,
} from "@/hooks/use-plan-sources";
import { planDayLabel } from "@/lib/plan-day-label";

/** What a new plan copies. */
export type PlanSource =
  | { readonly kind: "plan" | "template"; readonly id: string }
  | { readonly kind: "blank" };

const BLANK_SOURCE: PlanSource = { kind: "blank" };

const sameSource = (left: PlanSource, right: PlanSource): boolean =>
  left.kind === "blank" || right.kind === "blank"
    ? left.kind === right.kind
    : left.kind === right.kind && left.id === right.id;

const SourceRow = ({
  title,
  subtitle,
  detail,
  selected,
  onSelect,
}: {
  title: string;
  subtitle?: string | null;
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
            .filter((part) => part !== undefined && part !== null)
            .join(", ")}
          aria-pressed={selected}
        />
      }
      onClick={onSelect}
    >
      <span className="min-w-0 flex-1 truncate">
        {title}
        {subtitle === undefined || subtitle === null ? null : (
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
    matchesSearchText(search, name)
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
              subtitle={datedPlanLabel(dated)}
              detail={planDayLabel(dated.day)}
              {...rowProps({ kind: "plan", id: dated.plan.id })}
            />
          ))}
          <SourceRow title="Blank plan" {...rowProps(BLANK_SOURCE)} />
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
              title={datedPlanLabel(dated) ?? "Untitled"}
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
      placeholder="Search"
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

/** The chosen source in the words its row uses. */
const SourceValue = ({
  source,
  day,
  plans,
  pastPlans,
  templates,
}: {
  source: PlanSource;
  day: string;
  plans: readonly DatedPlan[];
  pastPlans: readonly DatedPlan[];
  templates: readonly PlanTemplate[];
}) => {
  if (source.kind === "blank") {
    return <span className="truncate">Blank plan</span>;
  }
  if (source.kind === "template") {
    return (
      <span className="truncate">
        {templates.find(({ id }) => id === source.id)?.name ?? "Template"}
      </span>
    );
  }
  const dated = plans.find(({ plan }) => plan.id === source.id);
  const suggestion = suggestPlanSources(pastPlans, day).find(
    ({ plan }) => plan.id === source.id
  );
  return (
    <>
      <span className="truncate">
        {suggestion?.reason ??
          (dated === undefined ? null : datedPlanLabel(dated)) ??
          "Untitled"}
      </span>
      {dated === undefined ? null : (
        <span className="text-muted-foreground shrink-0 tabular-nums">
          {planDayLabel(dated.day)}
        </span>
      )}
    </>
  );
};

/** What the new plan copies: a past plan, a template, or nothing. */
export const NewPlanSourceField = ({
  id,
  day,
  earlier: { history, plans, pastPlans },
  templates,
  source,
  settled,
  onSelect,
}: {
  id: string;
  day: string;
  earlier: Pick<
    ReturnType<typeof useEarlierPlans>,
    "history" | "plans" | "pastPlans"
  >;
  templates: ReturnType<typeof usePlanTemplates>;
  source: PlanSource;
  /** Whether the suggested source can no longer change. */
  settled: boolean;
  onSelect: (source: PlanSource) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const search = useDeferredValue(searchValue).trim();
  const templateList = templates.data ?? [];

  return (
    <Field>
      <FieldLabel htmlFor={id}>Start from</FieldLabel>
      <ResponsivePopover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          setSearchValue("");
        }}
      >
        <ResponsivePopoverTrigger
          render={
            <Button
              type="button"
              variant="input"
              id={id}
              className="w-full justify-between"
            />
          }
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {settled ? (
              <SourceValue
                source={source}
                day={day}
                plans={plans}
                pastPlans={pastPlans}
                templates={templateList}
              />
            ) : (
              <Skeleton variant="text" className="h-3.5 w-2/5" />
            )}
          </span>
          <ChevronsUpDown
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent
          title="Start from"
          align="start"
          className="w-(--anchor-width)"
        >
          <div className="flex flex-col gap-3 p-3 max-md:pt-0 md:max-h-[min(26rem,var(--available-height))]">
            <SourceSearch value={searchValue} onChange={setSearchValue} />
            <div className="flex min-h-0 flex-col gap-4 overscroll-contain md:overflow-y-auto">
              <QueryDataBoundary
                title="Couldn’t load templates"
                query={templates}
                className="px-3"
              >
                {null}
              </QueryDataBoundary>
              {history.isPending || templates.isPending ? (
                <SourcesSkeleton />
              ) : (
                <SourceList
                  day={day}
                  plans={plans}
                  pastPlans={pastPlans}
                  templates={templateList}
                  search={search}
                  selected={settled ? source : null}
                  onSelect={(nextSource) => {
                    onSelect(nextSource);
                    setOpen(false);
                    setSearchValue("");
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
        </ResponsivePopoverContent>
      </ResponsivePopover>
      <QueryDataBoundary title="Couldn’t load earlier plans" query={history}>
        {null}
      </QueryDataBoundary>
      {source.kind === "blank" ? null : (
        <FieldDescription>
          Copies the order and notes, not the people.
        </FieldDescription>
      )}
    </Field>
  );
};

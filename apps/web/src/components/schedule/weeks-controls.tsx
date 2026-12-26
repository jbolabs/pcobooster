import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLeadsTeams } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import type { WeeksStep } from "@/lib/schedule/weeks-page-plans";
import { parseWeeksView } from "@/lib/weeks-view";
import type { WeeksView } from "@/lib/weeks-view";

/** The choice that shows a leader's own teams in every service type; no service type has this id. */
export const LED_TEAMS_SCOPE = "teams-i-lead";

export const WeeksViewTabs = ({ view }: { view: WeeksView }) => {
  const navigate = useNavigate();
  return (
    <Tabs
      value={view}
      onValueChange={(value) => {
        const next = parseWeeksView(String(value));
        void navigate({
          to: ".",
          search: ({ from }) => ({
            view: next === "positions" ? undefined : next,
            from,
          }),
          replace: true,
          resetScroll: false,
        });
      }}
    >
      <TabsList>
        <TabsTrigger value="positions">Positions</TabsTrigger>
        <TabsTrigger value="people">People</TabsTrigger>
        <TabsTrigger value="unanswered">Unanswered</TabsTrigger>
      </TabsList>
    </Tabs>
  );
};

/** Goes to the weeks before or after the ones shown. Nothing where there is nowhere to go. */
export const WeeksSteps = ({
  earlier,
  later,
  disabled,
}: {
  earlier: WeeksStep | null;
  later: WeeksStep | null;
  disabled: boolean;
}) => {
  const navigate = useNavigate();
  if (earlier === null && later === null) {
    return null;
  }
  const stepButton = (
    label: string,
    step: WeeksStep | null,
    icon: ReactNode
  ) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      disabled={disabled || step === null}
      onClick={({ currentTarget }) => {
        // The new weeks start from the left, on the row someone was looking at.
        for (const scroller of [
          currentTarget.closest("[data-page-scroll]"),
          currentTarget.closest("[data-side-scroll]"),
        ]) {
          scroller?.scrollTo({ left: 0 });
        }
        void navigate({
          to: ".",
          search: ({ view }) => ({ view, from: step?.from }),
          replace: true,
          resetScroll: false,
        });
      }}
    >
      {icon}
    </Button>
  );
  return (
    <span className="-ml-2 flex pt-1 md:-ml-1.5">
      {stepButton("Earlier weeks", earlier, <ChevronLeft aria-hidden />)}
      {stepButton("Later weeks", later, <ChevronRight aria-hidden />)}
    </span>
  );
};

/** Which weeks to show: one service type's, or the teams this person leads in all of them. */
export const WeeksScopeSelect = ({ scope }: { scope: string }) => {
  const navigate = useNavigate();
  const { data: serviceTypes } = useServiceTypes();
  const leadsTeams = useLeadsTeams();
  return (
    <NativeSelect
      aria-label="Show"
      className="min-w-0 max-md:flex-1"
      value={scope}
      onChange={(event) => {
        void navigate({
          ...(event.target.value === LED_TEAMS_SCOPE
            ? { to: "/services/teams-i-lead" }
            : {
                to: "/services/$serviceTypeId",
                params: { serviceTypeId: event.target.value },
              }),
          search: ({ view }) => ({ view }),
          replace: true,
        });
      }}
    >
      {leadsTeams || scope === LED_TEAMS_SCOPE ? (
        <NativeSelectOption value={LED_TEAMS_SCOPE}>
          Teams I lead
        </NativeSelectOption>
      ) : null}
      {serviceTypes?.map(({ id, name }) => (
        <NativeSelectOption key={id} value={id}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
};

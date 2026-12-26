import { useNavigate } from "@tanstack/react-router";

import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLeadsTeams } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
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
          search: next === "positions" ? {} : { view: next },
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
          search: true,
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

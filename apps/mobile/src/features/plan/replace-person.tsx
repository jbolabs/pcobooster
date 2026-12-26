import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { weeksChoices } from "@pcobooster/planning-center-models/weeks-lineup";
import { useQueryClient } from "@tanstack/react-query";
import { Fragment } from "react";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { Hairline } from "../../components/hairline";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { ChoiceRow } from "./lineup-review";
import { loadWeeksCandidates } from "./lineup-weeks";
import { ReadStatus } from "./read-status";
import type { PlanIds } from "./reads";
import type { FilledSpot } from "./replaceable-spot";

/** The people who could take someone's place, best first. */
export const ReplacementChoices = ({
  ids,
  spot: { date, position, teamName },
  onChoose,
}: {
  ids: PlanIds;
  spot: FilledSpot;
  onChoose: (person: PersonWithAvailability) => void;
}) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const timeZone = useOrgTimeZone();
  const seat: OpenRosterSeat = {
    key: JSON.stringify([ids.planId, position.teamId, position.id]),
    planId: ids.planId,
    teamId: position.teamId,
    teamName,
    positionId: position.id,
    positionName: position.name,
    timePreferenceOptionId: position.timePreferenceOptionId ?? null,
  };
  const query = useQuery({
    queryKey: [context.scope, "lineupCandidates", "replace", seat.key],
    queryFn: async () =>
      await loadWeeksCandidates(context, cache, [
        { ids, date, groups: [], seats: [seat] },
      ]),
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (query.data === undefined) {
    return (
      <ReadStatus
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      />
    );
  }
  const people =
    weeksChoices(query.data, new Map(), timeZone).get(seat.key) ?? [];
  if (people.length === 0) {
    return (
      <AppText
        font="rowDetail"
        color={colors.inkSecondary}
        style={{ paddingHorizontal: Spacing.lg }}
      >
        No one free
      </AppText>
    );
  }
  return (
    <SurfaceCard padding="none">
      {people.map((person, index) => (
        <Fragment key={person.id}>
          {index === 0 ? null : (
            <Hairline inset={Spacing.lg + 32 + Spacing.md} />
          )}
          <ChoiceRow
            person={person}
            date={date}
            onPress={() => {
              onChoose(person);
            }}
          />
        </Fragment>
      ))}
    </SurfaceCard>
  );
};

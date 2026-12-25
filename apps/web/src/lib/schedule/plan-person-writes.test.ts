import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { queryKeys } from "@/lib/query-keys";
import { updatePlanPersonTimesMutationOptions } from "@/lib/schedule/plan-person-writes";

const lineupKey = queryKeys.teamPositions("service-1", "plan-1", null);

const lineup = (assignedTimeIds: string[]): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: [
      {
        id: "keys",
        name: "Keys",
        teamId: "band",
        filledPeople: ["nina", "gabe"].map((id) => ({
          id,
          personId: id,
          planPersonId: `on-plan-${id}`,
          name: id,
          status: "confirmed",
          rawStatus: "C",
          notification: null,
          assignedTimeIds,
        })),
      },
    ],
  },
];

const timesOf = (queryClient: QueryClient) =>
  queryClient
    .getQueryData<TeamPositionGroup[]>(lineupKey)?.[0]
    ?.positions[0]?.filledPeople?.map(
      ({ assignedTimeIds = [] }) => assignedTimeIds
    );

const input = {
  serviceTypeId: "service-1",
  planId: "plan-1",
  planPersonId: "on-plan-nina",
  personId: "nina",
  timeIds: ["evening"],
  previousTimeIds: ["morning"],
};

const setup = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(lineupKey, lineup(["morning"]));
  return queryClient;
};

describe("changing which times someone serves", () => {
  it("shows at once, for them alone, before Planning Center answers", async () => {
    const queryClient = setup();
    const answer = Promise.withResolvers<{ ok: true }>();
    const seen = Promise.withResolvers<string[] | undefined>();
    const saving = queryClient
      .getMutationCache()
      .build(
        queryClient,
        updatePlanPersonTimesMutationOptions(queryClient, async () => {
          seen.resolve(timesOf(queryClient)?.flat());
          return await answer.promise;
        })
      )
      .execute(input);

    await expect(seen.promise).resolves.toStrictEqual(["evening", "morning"]);
    answer.resolve({ ok: true });
    await expect(saving).resolves.toStrictEqual({ ok: true });
  });

  it("goes back when Planning Center refuses", async () => {
    const queryClient = setup();
    const saving = queryClient
      .getMutationCache()
      .build(
        queryClient,
        updatePlanPersonTimesMutationOptions(queryClient, async () => {
          await Promise.resolve();
          throw new Error("No access");
        })
      )
      .execute(input);

    await expect(saving).rejects.toThrow("No access");
    expect(timesOf(queryClient)).toStrictEqual([["morning"], ["morning"]]);
  });
});

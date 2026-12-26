import { Conflict } from "@pcobooster/contracts/faults/conflict";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { queryKeys } from "@/lib/query-keys";
import {
  replacePersonMutationOptions,
  updatePlanPersonTimesMutationOptions,
} from "@/lib/schedule/plan-person-writes";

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

/** Replaces Nina on Keys with Omar. */
const replaceNina = async (
  queryClient: QueryClient,
  undone: Promise<boolean>,
  answer: () => Promise<{ success: true; data: { id: string } }>
) =>
  await queryClient
    .getMutationCache()
    .build(
      queryClient,
      replacePersonMutationOptions(queryClient, undone, answer)
    )
    .execute({
      slot: {
        serviceTypeId: "service-1",
        planId: "plan-1",
        teamId: "band",
        positionId: "keys",
      },
      person: { id: "omar", fullName: "omar" },
      replaced: { planPersonId: "on-plan-nina", personId: "nina" },
    });

const keysOf = (queryClient: QueryClient) => {
  const position =
    queryClient.getQueryData<TeamPositionGroup[]>(lineupKey)?.[0]?.positions[0];
  return {
    people: position?.filledPeople?.map(({ name }) => name),
    open: position?.neededCount ?? 0,
  };
};

const added = async () =>
  await Promise.resolve({
    success: true as const,
    data: { id: "on-plan-omar" },
  });

describe("replacing someone", () => {
  it("shows the new person at once, with no more or fewer spots open", async () => {
    const queryClient = setup();
    const undone = Promise.withResolvers<boolean>();
    const saving = replaceNina(queryClient, undone.promise, added);

    await expect
      .poll(() => keysOf(queryClient))
      .toStrictEqual({ people: ["gabe", "omar"], open: 0 });
    undone.resolve(false);
    await saving;
    expect(keysOf(queryClient)).toStrictEqual({
      people: ["gabe", "omar"],
      open: 0,
    });
  });

  it("puts the first person back on undo and tells Planning Center nothing", async () => {
    const queryClient = setup();
    let asked = 0;
    await replaceNina(queryClient, Promise.resolve(true), async () => {
      asked += 1;
      return await added();
    });

    expect({ ...keysOf(queryClient), asked }).toStrictEqual({
      people: ["gabe", "nina"],
      open: 0,
      asked: 0,
    });
  });

  it.each([
    {
      refusal: "the first person couldn't be taken off",
      error: new NotFound({ message: "Not on the plan", resource: "person" }),
      after: { people: ["gabe", "nina"], open: 0 },
    },
    {
      refusal: "only the new person was refused",
      error: new Conflict({
        message: "Taken off",
        reason: "replacement-not-added",
      }),
      after: { people: ["gabe"], open: 1 },
    },
  ])("shows who is on when $refusal", async ({ error, after }) => {
    const queryClient = setup();

    await expect(
      replaceNina(queryClient, Promise.resolve(false), async () => {
        await Promise.resolve();
        throw error;
      })
    ).rejects.toBe(error);
    expect(keysOf(queryClient)).toStrictEqual(after);
  });
});

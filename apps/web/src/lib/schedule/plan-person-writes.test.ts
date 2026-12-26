import { Conflict } from "@pcobooster/contracts/faults/conflict";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { queryKeys } from "@/lib/query-keys";
import {
  changeDateMutationOptions,
  replacePersonMutationOptions,
  tradeDatesMutationOptions,
  updatePlanPersonTimesMutationOptions,
} from "@/lib/schedule/plan-person-writes";

const lineupKey = queryKeys.teamPositions("service-1", "plan-1", null);

const lineup = (
  assignedTimeIds: string[],
  people = ["nina", "gabe"]
): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: [
      {
        id: "keys",
        name: "Keys",
        teamId: "band",
        filledPeople: people.map((id) => ({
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

describe("changing someone's date", () => {
  const newLineupKey = queryKeys.teamPositions("service-1", "plan-2", null);

  /** Nina goes from plan 1 to an open spot on plan 2. */
  const moveNina = async (undone: Promise<boolean>, refusal?: Error) => {
    const queryClient = setup();
    queryClient.setQueryData(newLineupKey, lineup([], ["omar"]));
    const saving = queryClient
      .getMutationCache()
      .build(
        queryClient,
        changeDateMutationOptions(queryClient, undone, async () => {
          await Promise.resolve();
          if (refusal !== undefined) {
            throw refusal;
          }
          return { success: true as const, data: { id: "on-plan-new" } };
        })
      )
      .execute({
        slot: {
          serviceTypeId: "service-1",
          planId: "plan-2",
          teamId: "band",
          positionId: "keys",
        },
        person: { id: "nina", fullName: "nina" },
        left: { planId: "plan-1", planPersonId: "on-plan-nina" },
      });
    await Promise.allSettled([saving]);
    return [lineupKey, newLineupKey].map((key) =>
      queryClient
        .getQueryData<TeamPositionGroup[]>(key)?.[0]
        ?.positions[0]?.filledPeople?.map(({ name }) => name)
    );
  };

  it.each([
    {
      when: "it saves",
      undone: false,
      refusal: undefined,
      dates: [["gabe"], ["omar", "nina"]],
    },
    {
      when: "it is undone",
      undone: true,
      refusal: undefined,
      dates: [["gabe", "nina"], ["omar"]],
    },
    {
      when: "the new date is refused",
      undone: false,
      refusal: new NotFound({ message: "No such plan", resource: "plan" }),
      dates: [["gabe", "nina"], ["omar"]],
    },
    {
      when: "only the old date is refused",
      undone: false,
      refusal: new Conflict({ message: "Both", reason: "on-both-dates" }),
      dates: [
        ["gabe", "nina"],
        ["omar", "nina"],
      ],
    },
  ])("shows their dates when $when", async ({ undone, refusal, dates }) => {
    await expect(
      moveNina(Promise.resolve(undone), refusal)
    ).resolves.toStrictEqual(dates);
  });
});

describe("trading dates", () => {
  const otherLineupKey = queryKeys.teamPositions("service-1", "plan-2", null);
  const slot = {
    serviceTypeId: "service-1",
    planId: "plan-1",
    teamId: "band",
    positionId: "keys",
    positionName: "Keys",
  };

  /**
   * Nina gives Omar her date on plan 1, and takes his on plan 2. Planning Center refuses with
   * `refusal` when there is one.
   */
  const tradeNina = async (undone: Promise<boolean>, refusal?: Error) => {
    const queryClient = setup();
    queryClient.setQueryData(otherLineupKey, lineup([], ["omar"]));
    const saving = queryClient
      .getMutationCache()
      .build(
        queryClient,
        tradeDatesMutationOptions(queryClient, undone, async () => {
          await Promise.resolve();
          if (refusal !== undefined) {
            throw refusal;
          }
          return { success: true as const };
        })
      )
      .execute({
        first: {
          slot,
          person: { id: "omar", fullName: "omar" },
          replaced: { planPersonId: "on-plan-nina", personId: "nina" },
        },
        second: {
          slot: { ...slot, planId: "plan-2" },
          person: { id: "nina", fullName: "nina" },
          replaced: { planPersonId: "on-plan-omar", personId: "omar" },
        },
      });
    const [settled] = await Promise.allSettled([saving]);
    return {
      status: settled.status,
      dates: [lineupKey, otherLineupKey].map((key) =>
        queryClient
          .getQueryData<TeamPositionGroup[]>(key)?.[0]
          ?.positions[0]?.filledPeople?.map(({ name }) => name)
      ),
    };
  };

  it("puts each on the other's date", async () => {
    await expect(tradeNina(Promise.resolve(false))).resolves.toStrictEqual({
      status: "fulfilled",
      dates: [["gabe", "omar"], ["nina"]],
    });
  });

  it("puts both back on undo", async () => {
    await expect(
      tradeNina(Promise.resolve(true), new Error("Not sent"))
    ).resolves.toStrictEqual({
      status: "fulfilled",
      dates: [["gabe", "nina"], ["omar"]],
    });
  });

  it.each([
    {
      refusal: "the first date was refused",
      error: new NotFound({ message: "Not on the plan", resource: "person" }),
      dates: [["gabe", "nina"], ["omar"]],
    },
    {
      refusal: "only the second date was refused",
      error: new Conflict({ message: "Half", reason: "trade-half-done" }),
      dates: [["gabe", "omar"], ["omar"]],
    },
  ])("shows who is on when $refusal", async ({ error, dates }) => {
    await expect(
      tradeNina(Promise.resolve(false), error)
    ).resolves.toStrictEqual({ status: "rejected", dates });
  });
});

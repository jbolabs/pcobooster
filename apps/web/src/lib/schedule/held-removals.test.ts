import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryKeys } from "@/lib/query-keys";

import { holdRemoval, sendHeldRemovals } from "./held-removals";
import { removePlanPersonMutationOptions } from "./plan-person-writes";

const positionsKey = queryKeys.teamPositions("type-1", "plan-1", null);

const keysFilledByDakota: TeamPositionGroup[] = [
  {
    teamId: "team-1",
    teamName: "Band",
    positions: [
      {
        id: "keys",
        name: "Keys",
        teamId: "team-1",
        teamName: "Band",
        filledPeople: [
          {
            id: "dakota",
            personId: "dakota",
            planPersonId: "pp-1",
            name: "Dakota Bennett",
            status: "confirmed",
            rawStatus: "C",
            photoThumbnailUrl: null,
            notification: null,
          },
        ],
      },
    ],
  },
];

/** Unschedules Dakota over a fake Planning Center that records what it is asked to remove. */
const unscheduleDakota = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(positionsKey, keysFilledByDakota);
  const removed: string[] = [];
  const end = holdRemoval("pp-1", async (undone) => {
    await queryClient
      .getMutationCache()
      .build(
        queryClient,
        removePlanPersonMutationOptions(
          queryClient,
          undone,
          async ({ planPersonId }) => {
            await Promise.resolve();
            removed.push(planPersonId);
            return { success: true };
          }
        )
      )
      .execute({
        planPersonId: "pp-1",
        context: { serviceTypeId: "type-1", planId: "plan-1" },
      });
  });
  const onKeys = () =>
    (
      queryClient.getQueryData<TeamPositionGroup[]>(positionsKey)?.[0]
        ?.positions[0]?.filledPeople ?? []
    ).map(({ name }) => name);
  return { end, onKeys, removed };
};

describe("unscheduling with undo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(async () => {
    await sendHeldRemovals();
    vi.useRealTimers();
  });

  it("clears the position now and tells Planning Center after eight seconds", async () => {
    const { onKeys, removed } = unscheduleDakota();
    await vi.advanceTimersByTimeAsync(7900);
    expect({ onKeys: onKeys(), removed: [...removed] }).toStrictEqual({
      onKeys: [],
      removed: [],
    });

    await vi.advanceTimersByTimeAsync(200);
    expect(removed).toStrictEqual(["pp-1"]);
  });

  it("puts them back on undo and never tells Planning Center", async () => {
    const { end, onKeys, removed } = unscheduleDakota();
    await vi.advanceTimersByTimeAsync(3000);
    end?.(true);
    await vi.advanceTimersByTimeAsync(10_000);

    expect({ onKeys: onKeys(), removed }).toStrictEqual({
      onKeys: ["Dakota Bennett"],
      removed: [],
    });
  });

  it("finishes the removal before a later write goes out", async () => {
    const { removed } = unscheduleDakota();
    await sendHeldRemovals();

    expect(removed).toStrictEqual(["pp-1"]);
  });
});

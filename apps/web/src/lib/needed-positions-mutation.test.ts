import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import {
  closeSpotsMutationOptions,
  neededPositionsMutationOptions,
} from "@/lib/needed-positions-mutation";
import { queryKeys } from "@/lib/query-keys";

const position = { id: "alto", teamId: "vocals", name: "Alto" };
const key = queryKeys.teamPositions("youth", "small-groups", null);
const setup = (open = 2) => {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  client.setQueryData<TeamPositionGroup[]>(key, [
    {
      teamId: "vocals",
      teamName: "Vocals",
      positions: [{ ...position, neededCount: open, filledPendingCount: 1 }],
    },
  ]);
  return client;
};
const read = (client: QueryClient) =>
  client.getQueryData<TeamPositionGroup[]>(key)?.[0]?.positions[0];

const captureFailure = async (operation: Promise<unknown>) => {
  try {
    await operation;
    return null;
  } catch (error) {
    return error;
  }
};

describe(neededPositionsMutationOptions, () => {
  it("updates the shared count while saving and reconciles the provider's actual count", async () => {
    const client = setup();
    const response = Promise.withResolvers<{ openCount: number }>();
    response.resolve({ openCount: 4 });
    const options = neededPositionsMutationOptions(
      client,
      "youth",
      "small-groups",
      async () => {
        expect(read(client)).toMatchObject({
          name: "Alto",
          neededCount: 3,
          filledPendingCount: 1,
        });
        return await response.promise;
      },
      {
        onError: () => {
          throw new Error("Unexpected failure");
        },
        onClosed: () => {
          throw new Error("Unexpected close");
        },
      }
    );
    await client
      .getMutationCache()
      .build(client, options)
      .execute({ position, change: "add" });
    expect(read(client)).toMatchObject({
      name: "Alto",
      neededCount: 4,
      filledPendingCount: 1,
    });
  });

  it("rolls a failed removal back and never invents an opening when a zero-count edit fails", async () => {
    const client = setup(0);
    let errors = 0;
    const options = neededPositionsMutationOptions(
      client,
      "youth",
      "small-groups",
      () => {
        throw new Error("Provider unavailable");
      },
      {
        onError: () => {
          errors += 1;
        },
        onClosed: () => {
          throw new Error("Unexpected close");
        },
      }
    );
    await expect(
      client
        .getMutationCache()
        .build(client, options)
        .execute({ position, change: "remove" })
    ).rejects.toThrow("Provider unavailable");
    expect({ errors, position: read(client) }).toMatchObject({
      errors: 1,
      position: { name: "Alto", neededCount: 0, filledPendingCount: 1 },
    });
  });

  it("restores only a failed click while another click is queued", async () => {
    const client = setup();
    const firstWrite = Promise.withResolvers<{ openCount: number }>();
    const firstStarted = Promise.withResolvers<null>();
    let writes = 0;
    const options = neededPositionsMutationOptions(
      client,
      "youth",
      "small-groups",
      async () => {
        writes += 1;
        if (writes === 1) {
          firstStarted.resolve(null);
          return await firstWrite.promise;
        }
        expect(read(client)?.neededCount).toBe(3);
        return { openCount: 3 };
      },
      { onError: () => {}, onClosed: () => {} }
    );
    const first = client
      .getMutationCache()
      .build(client, options)
      .execute({ position, change: "add" });
    const failure = captureFailure(first);
    await firstStarted.promise;
    const second = client
      .getMutationCache()
      .build(client, options)
      .execute({ position, change: "add" });
    firstWrite.reject(new Error("Offline"));
    await expect(failure).resolves.toMatchObject({ message: "Offline" });
    await second;
    expect(read(client)).toMatchObject({
      neededCount: 3,
      filledPendingCount: 1,
    });
  });

  it("says which position closed once its last opening is removed", async () => {
    const client = setup(2);
    const closed: string[] = [];
    let open = 2;
    const options = neededPositionsMutationOptions(
      client,
      "youth",
      "small-groups",
      async () => {
        open -= 1;
        return await Promise.resolve({ openCount: open });
      },
      {
        onError: () => {},
        onClosed: ({ name }) => {
          closed.push(`${name} after ${2 - open}`);
        },
      }
    );
    const remove = async () =>
      await client
        .getMutationCache()
        .build(client, options)
        .execute({ position, change: "remove" });
    await remove();
    await remove();
    expect(closed).toStrictEqual(["Alto after 2"]);
  });
});

describe(closeSpotsMutationOptions, () => {
  const plan = { serviceTypeId: "youth", planId: "small-groups" };
  const closeTwo = async (
    client: QueryClient,
    undone: boolean,
    close: (input: { count: number }) => Promise<{ openCount: number }>
  ) =>
    await captureFailure(
      client
        .getMutationCache()
        .build(
          client,
          closeSpotsMutationOptions(
            client,
            plan,
            Promise.resolve(undone),
            close
          )
        )
        .execute({ ...plan, position, count: 2 })
    );

  it("shows the spots closed while they are being closed", async () => {
    const client = setup(3);
    const seen: unknown[] = [];
    await closeTwo(client, false, async ({ count }) => {
      seen.push([count, read(client)?.neededCount]);
      return await Promise.resolve({ openCount: 1 });
    });
    expect(seen).toStrictEqual([[2, 1]]);
    expect(read(client)).toMatchObject({ neededCount: 1 });
  });

  it("opens them again on screen when undone, without writing", async () => {
    const client = setup(3);
    const failure = await closeTwo(client, true, () => {
      throw new Error("Wrote after Undo");
    });
    expect(failure).toBeNull();
    expect(read(client)).toMatchObject({ neededCount: 3 });
  });

  it("opens them again on screen when Planning Center refuses", async () => {
    const client = setup(3);
    await closeTwo(client, false, () => {
      throw new Error("Refused");
    });
    expect(read(client)).toMatchObject({ neededCount: 3 });
  });
});

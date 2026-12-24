import { getFutureBlockoutsForPerson } from "@pcobooster/api/modules/planning-center/get-person-blockouts";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resource = (
  type: string,
  id: string,
  day: string,
  attributes: PCResource["attributes"] = {}
): PCResource => ({
  type,
  id,
  attributes: {
    reason: "Class",
    starts_at: `${day}T07:00:00Z`,
    ends_at: `${day}T20:00:00Z`,
    time_zone: "America/Los_Angeles",
    ...attributes,
  },
});

const readBlockouts = async (
  parents: PCResource[],
  datesByBlockout: Record<string, PCResource[]>
) =>
  await Effect.runPromise(
    getFutureBlockoutsForPerson("person-1", {
      peopleService: {
        getPersonBlockouts: () => Effect.succeed(parents),
        getPersonBlockoutDates: (_personId, blockoutId) =>
          Effect.succeed(datesByBlockout[blockoutId] ?? []),
      },
    })
  );

describe(getFutureBlockoutsForPerson, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-10T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the coming dates of a repeating blockout that began in the past", async () => {
    const blockouts = await readBlockouts(
      [
        resource("Blockout", "class", "2026-09-30", {
          repeat_frequency: "every_1",
          repeat_period: "weekly",
          repeat_until: null,
        }),
        resource("Blockout", "trip", "2026-10-12", {
          reason: "Trip",
          repeat_frequency: "no_repeat",
        }),
        resource("Blockout", "old-trip", "2026-10-02", {
          repeat_frequency: "no_repeat",
        }),
      ],
      {
        class: [
          resource("BlockoutDate", "1", "2026-10-07"),
          resource("BlockoutDate", "2", "2026-10-14"),
          resource("BlockoutDate", "3", "2026-10-21"),
        ],
      }
    );
    expect(
      blockouts.map(({ id, reason, startsAt, repeatingBlockoutId }) => [
        id,
        reason,
        startsAt.toISOString().slice(0, 10),
        repeatingBlockoutId ?? null,
      ])
    ).toStrictEqual([
      ["class:2", "Class", "2026-10-14", "class"],
      ["class:3", "Class", "2026-10-21", "class"],
      ["trip", "Trip", "2026-10-12", null],
    ]);
  });
});

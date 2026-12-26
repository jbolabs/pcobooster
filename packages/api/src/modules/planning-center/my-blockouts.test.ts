import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  addWholeDayBlockout,
  getMyBlockoutDatesPage,
  getMyBlockoutsPage,
} from "./my-blockouts";

const ZONE = "America/Los_Angeles";
const NOW = new Date("2026-11-10T20:00:00Z");

const blockout = (
  id: string,
  startsAt: string,
  endsAt: string,
  attributes: PCResource["attributes"] = {}
): PCResource => ({
  type: "Blockout",
  id,
  attributes: {
    starts_at: startsAt,
    ends_at: endsAt,
    time_zone: ZONE,
    repeat_frequency: "no_repeat",
    ...attributes,
  },
});

const page = (data: PCResource[]) =>
  Effect.succeed({ data, included: [], nextOffset: null });

const weekly = (id: string, until: string | null) =>
  blockout(id, "2026-01-06T08:00:00Z", "2026-01-07T07:59:59Z", {
    repeat_frequency: "every_1",
    repeat_until: until,
  });

describe(getMyBlockoutsPage, () => {
  it("names the days in the blockout's zone and drops those that ended", async () => {
    const result = await Effect.runPromise(
      getMyBlockoutsPage(
        { personId: "p", offset: 0, orgTimeZone: ZONE, now: NOW },
        {
          getPersonBlockoutsPage: () =>
            page([
              blockout("over", "2026-11-08T08:00:00Z", "2026-11-10T07:59:59Z"),
              // 9 PM Pacific on the 12th is already the 13th in UTC.
              blockout(
                "evening",
                "2026-11-13T02:00:00Z",
                "2026-11-13T05:00:00Z"
              ),
              // Midnight to midnight ends on the day before.
              blockout("trip", "2026-11-20T08:00:00Z", "2026-11-22T08:00:00Z", {
                reason: "Family trip",
              }),
            ]),
        }
      )
    );
    expect(
      result.blockouts.map(({ id, startDay, endDay, allDay, reason }) => ({
        id,
        startDay,
        endDay,
        allDay,
        reason,
      }))
    ).toStrictEqual([
      {
        id: "evening",
        startDay: "2026-11-12",
        endDay: "2026-11-12",
        allDay: false,
        reason: "",
      },
      {
        id: "trip",
        startDay: "2026-11-20",
        endDay: "2026-11-21",
        allDay: true,
        reason: "Family trip",
      },
    ]);
  });

  it("keeps a repeating blockout until its last repeat", async () => {
    const result = await Effect.runPromise(
      getMyBlockoutsPage(
        { personId: "p", offset: 0, orgTimeZone: ZONE, now: NOW },
        {
          getPersonBlockoutsPage: () =>
            page([
              weekly("forever", null),
              weekly("ongoing", "2026-12-31"),
              weekly("finished", "2026-06-30"),
            ]),
        }
      )
    );
    expect(
      result.blockouts.map(({ id, repeats }) => ({ id, repeats }))
    ).toStrictEqual([
      { id: "forever", repeats: true },
      { id: "ongoing", repeats: true },
    ]);
  });
});

describe(getMyBlockoutDatesPage, () => {
  it("lists only the repeats still ahead, today included", async () => {
    const result = await Effect.runPromise(
      getMyBlockoutDatesPage(
        {
          personId: "p",
          blockoutId: "weekly",
          offset: 0,
          orgTimeZone: ZONE,
          now: NOW,
        },
        {
          getPersonBlockoutDatesPage: () =>
            page([
              blockout("1", "2026-11-03T08:00:00Z", "2026-11-04T07:59:59Z"),
              blockout("2", "2026-11-10T08:00:00Z", "2026-11-11T07:59:59Z"),
              blockout("3", "2026-11-17T08:00:00Z", "2026-11-18T07:59:59Z"),
            ]),
        }
      )
    );
    expect(result.dates.map(({ startDay }) => startDay)).toStrictEqual([
      "2026-11-10",
      "2026-11-17",
    ]);
  });
});

describe(addWholeDayBlockout, () => {
  it("blocks whole organization days across the end of daylight saving", async () => {
    const sent: object[] = [];
    await Effect.runPromise(
      addWholeDayBlockout(
        "person-7",
        { startDay: "2026-10-31", endDay: "2026-11-01", reason: "Away" },
        ZONE,
        {
          createPersonBlockout: (personId, input) => {
            sent.push({ personId, ...input });
            return Effect.succeed({
              type: "Blockout",
              id: "blockout-1",
              attributes: {},
            });
          },
        }
      )
    );
    expect(sent).toStrictEqual([
      {
        personId: "person-7",
        startsAt: "2026-10-31T07:00:00.000Z",
        endsAt: "2026-11-02T07:59:59.000Z",
        reason: "Away",
      },
    ]);
  });
});

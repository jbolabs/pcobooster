import { getAdjacentPlans } from "@pcobooster/api/modules/planning-center/get-adjacent-plans";
import { getPlansForServiceType } from "@pcobooster/api/modules/planning-center/get-plans";
import { getSongHistory } from "@pcobooster/api/modules/planning-center/song-history";
import {
  createPlanningCenterReadCaches,
  createPlanningCenterServices,
} from "@pcobooster/api/planning-center/services/factory";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Planning Center for an organization in `timeZone` whose every collection holds `resources`. */
const servicesIn = (timeZone: string, resources: PCResource[]) =>
  createPlanningCenterServices(
    "token",
    "UTC",
    httpClientFor(async (input) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const organization = {
        type: "Organization",
        id: "1",
        attributes: { time_zone: timeZone },
      };
      const single = resources.find(({ id }) =>
        url.pathname.endsWith(`/plans/${id}`)
      );
      return await Promise.resolve(
        Response.json({
          data:
            url.pathname === "/services/v2"
              ? organization
              : (single ?? resources),
        })
      );
    }),
    createPlanningCenterReadCaches(null)
  );

const plan = (id: string, sortDate: string): PCResource => ({
  type: "Plan",
  id,
  attributes: { title: id, sort_date: sortDate },
});

describe("plan dates", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime("2026-12-25T01:30:02Z");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a plan with no times on the day it was read", async () => {
    // Planning Center dates it with the current time, in true UTC.
    const services = servicesIn("America/Los_Angeles", [
      plan("1", "2026-12-25T01:30:00Z"),
    ]);

    const plans = await Effect.runPromise(
      getPlansForServiceType("service-type", {
        plansService: services.plans,
        resolveTimeZone: services.organizationTimeZone,
      })
    );

    expect(
      plans.map(
        ({ sortDate }) =>
          sortDate && formatPlanDate(sortDate, "America/Los_Angeles")
      )
    ).toStrictEqual(["Thu, Dec 24, 2026"]);
  });

  it.each([
    {
      name: "a sunrise service in daylight time",
      timeZone: "America/Los_Angeles",
      day: "2027-03-28",
      wallTime: "2027-03-28T06:30:00Z",
      instant: "2027-03-28T13:30:00.000Z",
      label: "Sun, Mar 28, 2027",
    },
    {
      name: "a sunrise service in standard time",
      timeZone: "America/Los_Angeles",
      day: "2026-12-06",
      wallTime: "2026-12-06T06:30:41Z",
      instant: "2026-12-06T14:30:41.000Z",
      label: "Sun, Dec 6, 2026",
    },
    {
      name: "the morning the clocks go forward",
      timeZone: "America/Los_Angeles",
      day: "2027-03-14",
      wallTime: "2027-03-14T06:00:00Z",
      instant: "2027-03-14T13:00:00.000Z",
      label: "Sun, Mar 14, 2027",
    },
    {
      name: "an evening service",
      timeZone: "America/Los_Angeles",
      day: "2026-12-11",
      wallTime: "2026-12-11T19:00:00Z",
      instant: "2026-12-12T03:00:00.000Z",
      label: "Fri, Dec 11, 2026",
    },
    {
      name: "an afternoon service far ahead of UTC",
      timeZone: "Pacific/Auckland",
      day: "2026-12-06",
      wallTime: "2026-12-06T17:00:00Z",
      instant: "2026-12-06T04:00:00.000Z",
      label: "Sun, Dec 6, 2026",
    },
  ])("lists $name on its own day", async (example) => {
    const services = servicesIn(example.timeZone, [
      plan("1", example.wallTime),
    ]);

    const plans = await Effect.runPromise(
      getPlansForServiceType(
        "service-type",
        {
          plansService: services.plans,
          resolveTimeZone: services.organizationTimeZone,
        },
        example.day
      )
    );

    expect(
      plans.map(({ sortDate }) => [
        sortDate?.toISOString(),
        sortDate && formatPlanDate(sortDate, example.timeZone),
      ])
    ).toStrictEqual([[example.instant, example.label]]);
  });

  it("orders a sunrise service before the same morning's next service", async () => {
    const services = servicesIn("America/Los_Angeles", [
      plan("sunrise", "2027-03-28T06:30:00Z"),
      plan("morning", "2027-03-28T10:00:00Z"),
    ]);

    const next = await Effect.runPromise(
      getAdjacentPlans("service-type", "sunrise", "next", {
        plansService: services.plans,
        resolveTimeZone: services.organizationTimeZone,
      })
    );

    expect(
      next.map(({ id, sortDate }) => [id, sortDate?.toISOString()])
    ).toStrictEqual([["morning", "2027-03-28T17:00:00.000Z"]]);
  });

  it("dates schedules and song history like their plans", async () => {
    const services = servicesIn("America/Los_Angeles", [
      {
        type: "Schedule",
        id: "1",
        attributes: {
          sort_date: "2027-03-28T06:30:00Z",
          plan_sort_date: "2027-03-28T06:30:00Z",
        },
      },
    ]);

    const schedules = await Effect.runPromise(
      services.people.getPersonUpcomingSchedulesPage("person", "2027-03-01", 0)
    );
    const history = await Effect.runPromise(
      getSongHistory("song", new Date("2027-04-01T19:00:00Z"), {
        songs: services.songs,
        resolveTimeZone: services.organizationTimeZone,
      })
    );

    expect(schedules.data[0]?.attributes.sort_date).toBe(
      "2027-03-28T13:30:00Z"
    );
    expect(history.entries[0]?.sortDate.toISOString()).toBe(
      "2027-03-28T13:30:00.000Z"
    );
  });
});

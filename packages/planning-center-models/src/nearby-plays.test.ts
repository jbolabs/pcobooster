import { nearbyPlayOf } from "@pcobooster/planning-center-models/nearby-plays";
import { describe, expect, it } from "vitest";

const play = (day: string, serviceTypeId: string) => ({
  planId: `${serviceTypeId}-${day}`,
  serviceTypeId,
  sortDate: new Date(`${day}T18:00:00Z`),
});

/** For Sunday Jan 31, chosen on Jan 20. */
const nearest = (...entries: ReturnType<typeof play>[]) =>
  nearbyPlayOf(
    entries,
    {
      planId: "sunday-2027-01-31",
      serviceTypeId: "sunday",
      planDate: new Date("2027-01-31T18:00:00Z"),
    },
    new Date("2027-01-20T18:00:00Z")
  )?.planId ?? null;

describe(nearbyPlayOf, () => {
  it("is the nearest plan still to come, in any service", () => {
    expect([
      nearest(
        play("2027-02-14", "sunday"),
        play("2027-01-31", "sunday"),
        play("2027-01-27", "midweek"),
        play("2027-01-06", "midweek")
      ),
      nearest(play("2027-04-04", "sunday")),
    ]).toStrictEqual(["midweek-2027-01-27", "sunday-2027-04-04"]);
  });

  it("is another service's recent past, but not this one's or anyone's long ago", () => {
    expect([
      nearest(play("2027-01-17", "sunday"), play("2027-01-13", "midweek")),
      nearest(play("2027-01-17", "sunday")),
      nearest(play("2026-12-30", "midweek")),
    ]).toStrictEqual(["midweek-2027-01-13", null, null]);
  });
});

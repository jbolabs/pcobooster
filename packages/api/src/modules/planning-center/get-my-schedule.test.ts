import { PlanningCenterRateLimitError } from "@pcobooster/api/planning-center/rate-limit-error";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { getMyPastYearPage, getMySchedulePage } from "./get-my-schedule";

describe("personal schedule pages", () => {
  it("returns personal assignments beyond the agenda window with continuation", async () => {
    const result = await Effect.runPromise(
      getMySchedulePage("person-7", 100, "2026-10-30", {
        getPersonUpcomingSchedulesPage: (personId, after, offset) =>
          Effect.succeed({
            data: ["assignment-1"].map((id) => ({
              type: "Schedule",
              id,
              attributes: {
                // The plan opens a day before the services this person is on.
                sort_date: "2027-12-24T19:00:00Z",
                status: "C",
                can_accept_partial: true,
                service_type_name: "Christmas",
                team_name: "Worship",
                team_position_name: `${personId}:${after}:${offset}`,
              },
              relationships: {
                plan: { data: { type: "Plan", id: "plan-9" } },
                service_type: { data: { type: "ServiceType", id: "type-2" } },
                times: {
                  data: [
                    { type: "PlanTime", id: "rehearsal" },
                    { type: "PlanTime", id: "evening" },
                    { type: "PlanTime", id: "morning" },
                  ],
                },
              },
            })),
            included: [
              ["rehearsal", "rehearsal", "2027-12-24T19:00:00Z"],
              ["evening", "service", "2027-12-26T01:00:00Z"],
              ["morning", "service", "2027-12-25T19:00:00Z"],
              ["not-mine", "service", "2027-12-25T21:00:00Z"],
            ].map(([id = "", time_type = "", starts_at = ""]) => ({
              type: "PlanTime",
              id,
              attributes: { time_type, starts_at },
            })),
            nextOffset: 200,
          }),
      })
    );
    expect(result).toStrictEqual({
      entries: [
        {
          id: "assignment-1",
          status: "confirmed",
          canAnswerByTime: true,
          serviceTimes: [
            new Date("2027-12-25T19:00:00Z"),
            new Date("2027-12-26T01:00:00Z"),
          ],
          otherTimeIds: ["rehearsal"],
          planId: "plan-9",
          serviceTypeId: "type-2",
          serviceTypeName: "Christmas",
          sortDate: new Date("2027-12-25T19:00:00Z"),
          assignment: "Worship · person-7:2026-10-30:100",
        },
      ],
      nextOffset: 200,
    });
  });

  it("skips inaccessible or undated plans while retaining the provider continuation", async () => {
    const result = await Effect.runPromise(
      getMySchedulePage("p", 0, "2026-10-30", {
        getPersonUpcomingSchedulesPage: () =>
          Effect.succeed({
            data: [
              { id: "hidden", visible: false, date: "2020-01-01T19:00:00Z" },
              { id: "undated", visible: true, date: "" },
              { id: "invalid", visible: true, date: "not a date" },
            ].map(({ id, visible, date }) => ({
              type: "Schedule",
              id,
              attributes: { plan_visible_to_me: visible, sort_date: date },
              relationships: {
                plan: { data: { type: "Plan", id } },
                service_type: {
                  data: { type: "ServiceType", id: "service-1" },
                },
              },
            })),
            included: [],
            nextOffset: 100,
          }),
      })
    );
    expect(result).toStrictEqual({ entries: [], nextOffset: 100 });
  });

  it("keeps provider rate limits as failures instead of claiming an empty schedule", async () => {
    const result = await Effect.runPromise(
      getMySchedulePage("person-7", 0, "2026-10-30", {
        getPersonUpcomingSchedulesPage: () =>
          Effect.fail(
            new PlanningCenterRateLimitError({
              retryAfterSeconds: 12,
              reason: "budget",
            })
          ),
      }).pipe(Effect.flip)
    );
    expect(result).toMatchObject({
      _tag: "PlanningCenterRateLimitError",
      retryAfterSeconds: 12,
      reason: "budget",
    });
  });
});

const schedule = (id: string, status: string, planId: string | null) => ({
  type: "Schedule",
  id,
  attributes: { status, team_name: "Band", team_position_name: "Drums" },
  relationships: {
    plan: { data: planId === null ? null : { type: "Plan", id: planId } },
  },
});

describe("the plans of the past year", () => {
  it("lists each position’s plan and team, and leaves out one without a plan", async () => {
    const result = await Effect.runPromise(
      getMyPastYearPage("person-7", 100, "2025-10-30", {
        getPersonPlansPage: (personId, after, offset) =>
          Effect.succeed({
            data: [
              schedule("1", "C", `${personId}:${after}:${offset}`),
              schedule("2", "U", "plan-2"),
              schedule("3", "C", null),
            ],
            included: [],
            nextOffset: 200,
          }),
      })
    );
    expect(result).toStrictEqual({
      entries: [
        {
          planId: "person-7:2025-10-30:100",
          teamName: "Band",
          positionName: "Drums",
          status: "confirmed",
        },
        {
          planId: "plan-2",
          teamName: "Band",
          positionName: "Drums",
          status: "pending",
        },
      ],
      nextOffset: 200,
    });
  });
});

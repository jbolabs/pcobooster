import { getTeamPositionPeople } from "@pcobooster/api/modules/planning-center/get-team-position-people";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const position = (
  id: string,
  name: string,
  attributes: PCResource["attributes"]
): PCResource => ({
  type: "TeamPosition",
  id,
  attributes: { name, tags: [], tag_groups: [], ...attributes },
});

const assignment = (
  id: string,
  positionId: string,
  personId: string,
  createdAt: string
): PCResource => ({
  type: "PersonTeamPositionAssignment",
  id,
  attributes: {
    created_at: createdAt,
    schedule_preference: "Choose Weeks",
    preferred_weeks: ["1", "3"],
  },
  relationships: {
    person: { data: { type: "Person", id: personId } },
    team_position: { data: { type: "TeamPosition", id: positionId } },
  },
});

describe(getTeamPositionPeople, () => {
  it("lists every position in team order with its people and their org assignment day", async () => {
    const result = await Effect.runPromise(
      getTeamPositionPeople("band", {
        resolveTimeZone: Effect.succeed("America/Los_Angeles"),
        peopleService: {
          getTeamPositions: () =>
            Effect.succeed({
              data: [
                position("2", "Drums", { sequence: 2 }),
                position("1", "Bass", { sequence: 1 }),
                position("3", "Choir", {
                  sequence: 3,
                  tags: [{ id: "9", name: "Alto" }],
                }),
              ],
              included: [],
            }),
          getTeamPositionAssignments: () =>
            Effect.succeed({
              // 03:00 UTC on Oct 4 is still the evening of Oct 3 in Los Angeles.
              data: [assignment("a", "1", "ana", "2026-10-04T03:00:00Z")],
              included: [],
            }),
        },
      })
    );
    expect(result.positions).toStrictEqual([
      {
        id: "1",
        name: "Bass",
        filledByTags: false,
        people: [
          {
            personId: "ana",
            assignedOn: "2026-10-03",
            schedulePreference: "Choose Weeks",
            preferredWeeks: [1, 3],
          },
        ],
      },
      { id: "2", name: "Drums", filledByTags: false, people: [] },
      { id: "3", name: "Choir", filledByTags: true, people: [] },
    ]);
  });
});

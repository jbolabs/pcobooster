import { getPlanNotes } from "@pcobooster/api/modules/planning-center/get-plan-notes";
import { createBasicPlanningCenterClient } from "@pcobooster/api/planning-center/core-client";
import { PlanningCenterCatalogService } from "@pcobooster/api/planning-center/services/catalog-service";
import { PlanningCenterPlansService } from "@pcobooster/api/planning-center/services/plans-service";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testPlanningCenterToken } from "@pcobooster/api/testing/server";
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const NOTES = "/services/v2/service_types/st1/plans/p1/notes";
const TEAMS = "/services/v2/service_types/st1/team_positions";

const note = (
  id: string,
  category: { id: string; name: string },
  content: string | null,
  teamIds: string[]
) => ({
  type: "PlanNote",
  id,
  attributes: { category_name: category.name, content },
  relationships: {
    plan_note_category: { data: { type: "PlanNoteCategory", id: category.id } },
    teams: { data: teamIds.map((teamId) => ({ type: "Team", id: teamId })) },
  },
});

const parking = { id: "c1", name: "Parking" };
const clothes = { id: "c2", name: "What to wear" };

const categories = [
  { type: "PlanNoteCategory", id: "c1", attributes: { sequence: 2 } },
  { type: "PlanNoteCategory", id: "c2", attributes: { sequence: 1 } },
];

const team = (id: string, name: string) => ({
  type: "Team",
  id,
  attributes: { name },
});

/** Reads the notes of a plan from a Planning Center that answers only the given paths. */
const readNotes = async (answers: Record<string, JsonObject>) => {
  const client = createBasicPlanningCenterClient(
    testPlanningCenterToken,
    httpClientFor(async (input, init) => {
      const { pathname } = new URL(new Request(input, init).url);
      const answer = answers[pathname];
      return await Promise.resolve(
        answer === undefined
          ? Response.json({ errors: [{ title: "Forbidden" }] }, { status: 403 })
          : Response.json(answer)
      );
    })
  );
  return await Effect.runPromise(
    getPlanNotes(
      { serviceTypeId: "st1", planId: "p1" },
      {
        plansService: new PlanningCenterPlansService(
          client,
          Effect.succeed("America/Los_Angeles")
        ),
        catalogService: new PlanningCenterCatalogService(client),
      }
    )
  );
};

describe(getPlanNotes, () => {
  it("groups notes in the church's category order and names their teams", async () => {
    await expect(
      readNotes({
        [NOTES]: {
          data: [
            note("n1", parking, " Use the back lot ", ["t2", "t1"]),
            note("n2", clothes, "Dark colors", []),
            note("n3", parking, "Leave the front row free", ["t1", "gone"]),
            note("n4", clothes, "  ", ["t1"]),
            note("n5", clothes, null, ["t1"]),
          ],
          included: categories,
        },
        [TEAMS]: {
          data: [],
          included: [team("t1", "Band"), team("t2", "Audio")],
        },
      })
    ).resolves.toStrictEqual([
      {
        id: "c2",
        name: "What to wear",
        notes: [{ id: "n2", content: "Dark colors", teams: [] }],
      },
      {
        id: "c1",
        name: "Parking",
        notes: [
          { id: "n1", content: "Use the back lot", teams: ["Audio", "Band"] },
          {
            id: "n3",
            content: "Leave the front row free",
            teams: ["Another team", "Band"],
          },
        ],
      },
    ]);
  });

  it("needs no team names when no note is for a team", async () => {
    await expect(
      readNotes({
        [NOTES]: {
          data: [note("n1", parking, "Use the back lot", [])],
          included: categories,
        },
      })
    ).resolves.toStrictEqual([
      {
        id: "c1",
        name: "Parking",
        notes: [{ id: "n1", content: "Use the back lot", teams: [] }],
      },
    ]);
  });

  it("fails rather than reading as no notes", async () => {
    await expect(readNotes({})).rejects.toMatchObject({ status: 403 });
  });
});

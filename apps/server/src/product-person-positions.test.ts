/** The positions someone can be scheduled in, through the API Worker's router over a fake Planning Center. */
import {
  createPlanningCenterReadCaches,
  createPlanningCenterServices,
} from "@pcobooster/api/planning-center/services/factory";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testFeatureFlags, testServer } from "@pcobooster/api/testing/server";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Schema } from "effect";
import { describe, expect, it } from "vitest";

import { serveHttpForTest } from "./test-http";

const ref = (type: string, id: string) => ({ data: { type, id } });

const team = (
  id: string,
  name: string,
  attributes: PCResource["attributes"] = {}
): PCResource => ({
  type: "Team",
  id,
  attributes: { name, archived_at: null, deleted_at: null, ...attributes },
  relationships: { service_type: ref("ServiceType", "7") },
});

const position = (
  id: string,
  name: string,
  teamId: string,
  attributes: PCResource["attributes"] = {}
): PCResource => ({
  type: "TeamPosition",
  id,
  attributes: { name, tags: [], ...attributes },
  relationships: { team: ref("Team", teamId) },
});

const teams = [
  team("1", "Band"),
  team("2", "Vocals"),
  team("3", "Old band", { archived_at: "2026-01-01T00:00:00Z" }),
];
const positions = [
  position("11", "Keys", "1"),
  position("12", "Drums", "1"),
  position("21", "Alto", "2"),
  position("22", "Choir", "2", { tags: [{ id: "9", name: "Choir" }] }),
  position("31", "Bass", "3"),
];

const assignment = (
  id: string,
  positionId: string,
  attributes: PCResource["attributes"]
): PCResource => ({
  type: "PersonTeamPositionAssignment",
  id,
  attributes: { preferred_weeks: [], ...attributes },
  relationships: {
    person: ref("Person", "ana"),
    team_position: ref("TeamPosition", positionId),
  },
});

const bodySchema = Schema.fromJsonString(
  Schema.Struct({
    data: Schema.Struct({
      attributes: Schema.Record(Schema.String, Schema.Json),
    }),
  })
);

/** Ana sings alto, plays keys, and was on a team that is now archived. */
const setup = () => {
  const writes: string[] = [];
  let held = [
    assignment("a1", "21", { schedule_preference: "Every week" }),
    assignment("a2", "11", {
      schedule_preference: "Choose Weeks",
      preferred_weeks: ["1", "3"],
    }),
    assignment("a3", "31", { schedule_preference: "Every week" }),
  ];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    await Promise.resolve();
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const method = init?.method ?? "GET";
    if (method === "GET") {
      return Response.json(
        pathname.endsWith("/team_positions")
          ? { data: positions, included: teams }
          : { data: held, included: [...positions, ...teams] }
      );
    }
    writes.push(`${method} ${pathname}`);
    const { positionId, id = "a4" } =
      /team_positions\/(?<positionId>\d+)\/person_team_position_assignments(?:\/(?<id>\w+))?$/u.exec(
        pathname
      )?.groups ?? {};
    if (positionId === "12" && method === "DELETE") {
      return Response.json({ errors: [] }, { status: 403 });
    }
    if (method === "DELETE") {
      held = held.filter((entry) => entry.id !== id);
      return new Response(null, { status: 204 });
    }
    const { attributes } = Schema.decodeUnknownSync(bodySchema)(
      await new Request(input, init).text()
    ).data;
    const saved = assignment(id, positionId ?? "", {
      schedule_preference: "Every week",
      ...attributes,
    });
    held = [...held.filter((entry) => entry.id !== id), saved];
    return Response.json({ data: saved });
  };
  const services = createPlanningCenterServices(
    "positions-test-token",
    "America/Los_Angeles",
    httpClientFor(fetch),
    createPlanningCenterReadCaches(null)
  );
  const { client: makeClient } = serveHttpForTest({
    server: testServer({ featureFlags: testFeatureFlags({ people: true }) }),
    access: {
      authorize: async () => {
        await Promise.resolve();
        return {
          kind: "account",
          userId: "user-1",
          accessToken: "positions-test-token",
          accountId: "account-1",
          account: { id: "account-1", accountId: "me-7" },
          scopes: ["services"],
        };
      },
      createServices: () => services,
      presentationMode: () => false,
      presentationSeed: "test-seed",
    },
  });
  const client = makeClient();
  const read = async () => {
    const list = await client.run((api) =>
      api.people.positions({ params: { personId: "ana" } })
    );
    return list.map(
      ({ teamName, positionName, schedulePreference, preferredWeeks }) =>
        [teamName, positionName, schedulePreference, ...preferredWeeks].join(
          ", "
        )
    );
  };
  return { client, writes, read };
};

describe("someone’s positions", () => {
  it("lists them by team with how often, without archived teams", async () => {
    const { read } = setup();
    await expect(read()).resolves.toStrictEqual([
      "Band, Keys, Choose Weeks, 1, 3",
      "Vocals, Alto, Every week",
    ]);
  });

  it("adds one, which the next read shows", async () => {
    const { client, read, writes } = setup();
    await read();
    const added = await client.run((api) =>
      api.people.addPosition({
        params: { personId: "ana" },
        payload: { serviceTypeId: "7", positionId: "12" },
      })
    );
    expect(added).toStrictEqual({ id: "a4" });
    await expect(read()).resolves.toContain("Band, Drums, Every week");
    expect(writes).toStrictEqual([
      "POST /services/v2/service_types/7/team_positions/12/person_team_position_assignments",
    ]);
  });

  it("won’t add someone to a position Planning Center fills from tags", async () => {
    const { client, writes } = setup();
    await expect(
      client.run((api) =>
        api.people.addPosition({
          params: { personId: "ana" },
          payload: { serviceTypeId: "7", positionId: "22" },
        })
      )
    ).rejects.toMatchObject({
      message:
        "Choir is filled by tags in Planning Center. Give them its tag there instead.",
    });
    expect(writes).toStrictEqual([]);
  });

  it("changes how often, dropping the weeks when they no longer count", async () => {
    const { client, read } = setup();
    const change = async (
      assignmentId: string,
      schedulePreference: "Choose Weeks" | "Once a month",
      preferredWeeks: number[]
    ) =>
      await client.run((api) =>
        api.people.updatePosition({
          params: { personId: "ana", assignmentId },
          payload: { schedulePreference, preferredWeeks },
        })
      );
    await change("a1", "Choose Weeks", [4, 2]);
    await change("a2", "Once a month", [1]);
    await expect(read()).resolves.toStrictEqual([
      "Band, Keys, Once a month",
      "Vocals, Alto, Choose Weeks, 2, 4",
    ]);
    await expect(change("a1", "Choose Weeks", [])).rejects.toMatchObject({
      message: "Choose at least one week.",
    });
  });

  it("takes one from them, and says so when it was already gone", async () => {
    const { client, read } = setup();
    const remove = async () =>
      await client.run((api) =>
        api.people.removePosition({
          params: { personId: "ana", assignmentId: "a1" },
        })
      );
    await remove();
    await expect(read()).resolves.toStrictEqual([
      "Band, Keys, Choose Weeks, 1, 3",
    ]);
    await expect(remove()).rejects.toMatchObject({ _tag: "NotFound" });
  });

  it("says who to ask when Planning Center refuses", async () => {
    const { client } = setup();
    const { id } = await client.run((api) =>
      api.people.addPosition({
        params: { personId: "ana" },
        payload: { serviceTypeId: "7", positionId: "12" },
      })
    );
    await expect(
      client.run((api) =>
        api.people.removePosition({
          params: { personId: "ana", assignmentId: id },
        })
      )
    ).rejects.toMatchObject({
      _tag: "Forbidden",
      message:
        "Planning Center didn’t let you change this person’s positions. Ask the team’s leader or a Planning Center administrator.",
    });
  });
});

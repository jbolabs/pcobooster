import { createBasicPlanningCenterClient } from "@pcobooster/api/planning-center/core-client";
import { PlanningCenterPlanItemsService } from "@pcobooster/api/planning-center/services/plan-items-service";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testPlanningCenterToken } from "@pcobooster/api/testing/server";
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { getNoteCategories, setPlanItemNote } from "./plan-item-notes";

const ITEM = "/services/v2/service_types/st1/plans/p1/items/i1";

const note = (id: string, categoryId: string, name: string, text: string) => ({
  type: "ItemNote",
  id,
  attributes: { category_name: name, content: text },
  relationships: {
    item: { data: { type: "Item", id: "i1" } },
    item_note_category: { data: { type: "ItemNoteCategory", id: categoryId } },
  },
});

const added = note("n2", "lights", "Lights", "Blackout");
const changed = note("n1", "sound", "Sound", "Mics up at the bridge");
const itemWithSoundNote = {
  data: { type: "Item", id: "i1", attributes: {} },
  included: [note("n1", "sound", "Sound", "Mute the stage")],
};

const answer = (method: string): Response => {
  switch (method) {
    case "DELETE": {
      return new Response(null, { status: 204 });
    }
    case "POST": {
      return Response.json({ data: added });
    }
    case "PATCH": {
      return Response.json({ data: changed });
    }
    default: {
      return Response.json(itemWithSoundNote);
    }
  }
};

const category = (id: string, attributes: JsonObject) => ({
  type: "ItemNoteCategory",
  id,
  attributes,
});

/** Planning Center holding one item with a Sound note, recording each write it is sent. */
const planningCenter = () => {
  const writes: { method: string; path: string; body: unknown }[] = [];
  const service = new PlanningCenterPlanItemsService(
    createBasicPlanningCenterClient(
      testPlanningCenterToken,
      httpClientFor(async (input, init) => {
        const request = new Request(input, init);
        const text = await request.text();
        const body: unknown = text === "" ? null : JSON.parse(text);
        if (request.method !== "GET") {
          writes.push({
            method: request.method,
            path: new URL(request.url).pathname,
            body,
          });
        }
        return answer(request.method);
      })
    )
  );
  return {
    writes,
    set: async (categoryId: string, content: string) =>
      await Effect.runPromise(
        setPlanItemNote(
          {
            serviceTypeId: "st1",
            planId: "p1",
            itemId: "i1",
            categoryId,
            content,
          },
          service
        )
      ),
  };
};

describe("setting a team's note", () => {
  it("adds a note under a category the item has none in", async () => {
    const { set, writes } = planningCenter();
    await expect(set("lights", "Blackout")).resolves.toStrictEqual({
      id: "n2",
      category: "Lights",
      content: "Blackout",
    });
    expect(writes).toStrictEqual([
      {
        method: "POST",
        path: `${ITEM}/item_notes`,
        body: {
          data: {
            type: "ItemNote",
            attributes: {
              content: "Blackout",
              item_note_category_id: "lights",
            },
          },
        },
      },
    ]);
  });

  it("changes the note already there instead of adding a second one", async () => {
    const { set, writes } = planningCenter();
    await expect(set("sound", "Mics up at the bridge")).resolves.toStrictEqual({
      id: "n1",
      category: "Sound",
      content: "Mics up at the bridge",
    });
    expect(writes.map(({ method, path }) => `${method} ${path}`)).toStrictEqual(
      [`PATCH ${ITEM}/item_notes/n1`]
    );
  });

  it("removes the note when its text is cleared", async () => {
    const { set, writes } = planningCenter();
    await expect(set("sound", "")).resolves.toBeNull();
    expect(writes.map(({ method, path }) => `${method} ${path}`)).toStrictEqual(
      [`DELETE ${ITEM}/item_notes/n1`]
    );
  });
});

describe("note categories", () => {
  it("lists them in the church's order without the deleted ones", async () => {
    const categories = await Effect.runPromise(
      getNoteCategories("st1", {
        getNoteCategories: () =>
          Effect.succeed([
            category("3", { name: "Video", sequence: 3 }),
            category("1", { name: "Band", sequence: 1 }),
            category("2", {
              name: "Choir",
              sequence: 2,
              deleted_at: "2026-01-01T00:00:00Z",
            }),
          ]),
      })
    );
    expect(categories).toStrictEqual([
      { id: "1", name: "Band" },
      { id: "3", name: "Video" },
    ]);
  });
});

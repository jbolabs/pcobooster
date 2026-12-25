import { getPlanItems } from "@pcobooster/api/modules/planning-center/get-plan-items";
import type { PlanItemsReader } from "@pcobooster/api/modules/planning-center/get-plan-items";
import type { SuccessOf } from "@pcobooster/api/testing/effect";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";

const createFixture = () => {
  const getPlanItemsMock = vi.fn<PlanItemsReader["getPlanItems"]>();
  const planItemsReader = {
    getPlanItems: getPlanItemsMock,
  } satisfies PlanItemsReader;
  return { getPlanItemsMock, planItemsReader };
};

const ofItem = (id: string) => ({ item: { data: { type: "Item", id } } });

const assignment = (id: string, type: string, assignableId: string) => ({
  id,
  type: "ItemAssignment",
  attributes: { assignable_type: type },
  relationships: { assignable: { data: { type, id: assignableId } } },
});

const ledBy = (...ids: string[]) => ({
  item_assignments: {
    data: ids.map((id) => ({ type: "ItemAssignment", id })),
  },
});

describe(getPlanItems, () => {
  it("normalizes items with included song metadata and layout fallback", async () => {
    const { getPlanItemsMock, planItemsReader } = createFixture();
    getPlanItemsMock.mockReturnValue(
      Effect.succeed<SuccessOf<typeof getPlanItemsMock>>({
        data: [
          {
            id: "2",
            type: "Item",
            attributes: {
              title: "Welcome",
              item_type: "header",
              sequence: 2,
              service_position: "during",
            },
          },
          {
            id: "1",
            type: "Item",
            attributes: {
              title: "Praise",
              item_type: "song",
              sequence: 1,
              service_position: "during",
              length: 240,
              description: "Opener",
              html_details: "<p>Lights up</p>",
              custom_arrangement_sequence: ["Verse 1", "Chorus 1"],
            },
            relationships: {
              song: { data: { type: "Song", id: "song-1" } },
              arrangement: { data: { type: "Arrangement", id: "arr-1" } },
              key: { data: { type: "Key", id: "key-1" } },
              selected_layout: { data: { type: "Layout", id: "layout-1" } },
            },
          },
        ],
        included: [
          {
            id: "song-1",
            type: "Song",
            attributes: {
              title: "Praise",
              author: "Writer",
              themes: "Joy, Hope",
              last_scheduled_at: "2025-01-01T00:00:00Z",
            },
          },
          {
            id: "arr-1",
            type: "Arrangement",
            attributes: {
              name: "Default",
              sequence: ["Verse 1", "Chorus 1"],
              length: 240,
              bpm: 74,
              meter: "6/8",
            },
          },
          {
            id: "key-1",
            type: "Key",
            attributes: {
              name: "D",
              starting_key: "D",
              ending_key: "D",
            },
          },
        ],
      })
    );

    const items = await Effect.runPromise(
      getPlanItems("1", "2", planItemsReader)
    );

    expect(items.map((item) => item.id)).toStrictEqual(["1", "2"]);
    expect(items[0]).toMatchObject({
      title: "Praise",
      itemType: "song",
      song: {
        id: "song-1",
        title: "Praise",
      },
      arrangement: {
        id: "arr-1",
        name: "Default",
        bpm: 74,
        meter: "6/8",
      },
      key: {
        id: "key-1",
        name: "D",
      },
      layout: {
        id: "layout-1",
        name: "Selected layout",
      },
      customArrangementSequence: ["Verse 1", "Chorus 1"],
    });
  });

  it("reads each item's team notes and how long LIVE ran it", async () => {
    const { getPlanItemsMock, planItemsReader } = createFixture();
    getPlanItemsMock.mockReturnValue(
      Effect.succeed<SuccessOf<typeof getPlanItemsMock>>({
        data: [
          {
            id: "1",
            type: "Item",
            attributes: { title: "Welcome", sequence: 1 },
          },
          {
            id: "2",
            type: "Item",
            attributes: { title: "Sermon", sequence: 2 },
          },
        ],
        included: [
          {
            id: "n1",
            type: "ItemNote",
            attributes: { category_name: "Sound", content: "Mute stage\n" },
            relationships: ofItem("1"),
          },
          {
            id: "n2",
            type: "ItemNote",
            attributes: { category_name: "Lights", content: " " },
            relationships: ofItem("1"),
          },
          {
            id: "t2",
            type: "ItemTime",
            attributes: {
              exclude: false,
              live_start_at: "2026-12-20T19:00:00Z",
              live_end_at: "2026-12-20T19:02:10Z",
            },
            relationships: ofItem("1"),
          },
          {
            id: "t1",
            type: "ItemTime",
            attributes: {
              exclude: false,
              live_start_at: "2026-12-20T17:00:00Z",
              live_end_at: "2026-12-20T17:01:30Z",
            },
            relationships: ofItem("1"),
          },
          {
            id: "t3",
            type: "ItemTime",
            attributes: {
              exclude: false,
              live_start_at: "2026-12-20T17:01:30Z",
              live_end_at: null,
            },
            relationships: ofItem("2"),
          },
        ],
      })
    );

    const items = await Effect.runPromise(
      getPlanItems("1", "2", planItemsReader)
    );

    expect(items[0]).toMatchObject({
      notes: [{ id: "n1", category: "Sound", content: "Mute stage" }],
      liveLengths: [90, 130],
    });
    expect(items[1]).toMatchObject({ notes: [], liveLengths: [] });
  });

  it("reads who leads each item from the item's own list of assignments", async () => {
    const { getPlanItemsMock, planItemsReader } = createFixture();
    getPlanItemsMock.mockReturnValue(
      Effect.succeed<SuccessOf<typeof getPlanItemsMock>>({
        data: [
          {
            id: "1",
            type: "Item",
            attributes: { title: "Praise", sequence: 1 },
            relationships: ledBy("a1", "a2"),
          },
          {
            id: "2",
            type: "Item",
            attributes: { title: "Sermon", sequence: 2 },
            relationships: ledBy(),
          },
        ],
        included: [
          assignment("a2", "TeamPosition", "vocals"),
          assignment("a1", "Person", "sam"),
        ],
      })
    );

    const items = await Effect.runPromise(
      getPlanItems("1", "2", planItemsReader)
    );

    expect(items.map(({ leaders }) => leaders)).toStrictEqual([
      [
        { kind: "person", id: "sam" },
        { kind: "position", id: "vocals" },
      ],
      [],
    ]);
  });

  it("falls back to starting and ending key values when key name is blank", async () => {
    const { getPlanItemsMock, planItemsReader } = createFixture();
    getPlanItemsMock.mockReturnValue(
      Effect.succeed<SuccessOf<typeof getPlanItemsMock>>({
        data: [
          {
            id: "1",
            type: "Item",
            attributes: {
              title: "Response",
              item_type: "song",
              sequence: 1,
              service_position: "during",
            },
            relationships: {
              key: { data: { type: "Key", id: "key-1" } },
            },
          },
        ],
        included: [
          {
            id: "key-1",
            type: "Key",
            attributes: {
              name: "",
              starting_key: "Bb",
              ending_key: "C",
            },
          },
        ],
      })
    );

    const items = await Effect.runPromise(
      getPlanItems("1", "2", planItemsReader)
    );

    expect(items[0]?.key).toMatchObject({
      id: "key-1",
      name: "Bb -> C",
      startingKey: "Bb",
      endingKey: "C",
    });
  });
});

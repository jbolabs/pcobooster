import { buildDraft } from "@pcobooster/planning-center-models/plan-item-draft";
import { plannedSongOf } from "@pcobooster/planning-center-models/planned-song";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { createPlanHistory, stepOf } from "./plan-history";
import type { HistoryDirection } from "./plan-history";

const planItem = (id: string, changes: Partial<PlanItem> = {}): PlanItem => ({
  id,
  title: id,
  sequence: 1,
  itemType: "item",
  servicePosition: "during",
  length: 240,
  description: "",
  song: null,
  arrangement: null,
  key: null,
  htmlDetails: "",
  customArrangementSequence: [],
  layout: null,
  ...changes,
});

const plan = [planItem("welcome"), planItem("prayer"), planItem("sermon")];
const planOf = (...ids: string[]) => ids.map((id) => planItem(id));
const NOTHING_REMOVED: ReadonlySet<string> = new Set();

const take = (
  history: ReturnType<typeof createPlanHistory>,
  direction: HistoryDirection,
  items: PlanItem[],
  removed = NOTHING_REMOVED
) => history.take(direction, (change) => stepOf(items, removed, change));

const songItem = (title: string) =>
  planItem("first", {
    itemType: "song",
    title,
    description: "Start with pads",
    song: { id: title, title, author: "", themes: "", lastScheduledAt: null },
  });
const songOf = (title: string) => {
  const song = plannedSongOf(songItem(title));
  if (song === null) {
    throw new Error("The item has no song.");
  }
  return song;
};

describe("the run sheet's undo history", () => {
  it("undoes a move and then redoes it", () => {
    const history = createPlanHistory();
    history.record({
      kind: "move",
      itemId: "sermon",
      order: ["welcome", "prayer", "sermon"],
    });

    const moved = [planItem("sermon"), planItem("welcome"), planItem("prayer")];
    expect(take(history, "undo", moved)?.itemId).toBe("sermon");
    expect(history.canUndo()).toBeFalsy();

    expect(take(history, "redo", plan)?.change).toStrictEqual({
      kind: "move",
      itemId: "sermon",
      order: ["sermon", "welcome", "prayer"],
    });
    expect(history.canUndo()).toBeTruthy();
  });

  it("puts back one field and leaves edits made to the others since", () => {
    const history = createPlanHistory();
    const before = planItem("welcome", { length: 90 });
    const after = planItem("welcome", { length: 240 });
    history.record({
      kind: "edit",
      edit: {
        item: after,
        draft: buildDraft(before),
        length: 90,
        optimisticArrangement: null,
        optimisticKey: null,
      },
    });

    const step = take(history, "undo", [
      planItem("welcome", { length: 240, description: "Greet newcomers" }),
    ]);
    expect(step?.change).toMatchObject({
      edit: { length: 90, draft: { description: "Greet newcomers" } },
    });
    expect(step?.inverse).toMatchObject({ edit: { length: 240 } });
  });

  it("puts back a swapped song, and swaps it again", () => {
    const history = createPlanHistory();
    history.record({ kind: "song", itemId: "first", to: songOf("Mercy Road") });

    expect(
      take(history, "undo", [songItem("Until the Dawn")])?.change
    ).toMatchObject({ kind: "song", to: { title: "Mercy Road" } });
    expect(
      take(history, "redo", [songItem("Mercy Road")])?.change
    ).toMatchObject({ kind: "song", to: { title: "Until the Dawn" } });
  });

  it("skips a key chosen for a song that is no longer there", () => {
    const history = createPlanHistory();
    history.record({
      kind: "move",
      itemId: "first",
      order: ["first", "welcome"],
    });
    const before = songItem("Mercy Road");
    history.record({
      kind: "edit",
      edit: {
        item: before,
        draft: { ...buildDraft(before), keyId: "g" },
        length: before.length,
        optimisticArrangement: null,
        optimisticKey: null,
      },
    });

    expect(
      take(history, "undo", [planItem("welcome"), songItem("Until the Dawn")])
        ?.change.kind
    ).toBe("move");
  });

  it("puts a leader back, and does nothing once they lead again", () => {
    const history = createPlanHistory();
    const leader = { kind: "person", id: "sam" } as const;
    const back = {
      kind: "leader",
      itemId: "first",
      leader,
      leads: true,
    } as const;
    history.record(back);

    const song = songItem("Mercy Road");
    expect(stepOf([song], NOTHING_REMOVED, back)).toStrictEqual({
      itemId: "first",
      change: back,
      inverse: { ...back, leads: false },
    });
    expect([
      stepOf([{ ...song, leaders: [leader] }], NOTHING_REMOVED, back),
      take(history, "undo", [song])?.itemId,
    ]).toStrictEqual([null, "first"]);
  });

  it("puts back the order a song's sections had, but not onto another song", () => {
    const back = {
      kind: "order",
      itemId: "first",
      songId: "Mercy Road",
      order: ["Verse 1", "Chorus", "Bridge"],
    } as const;
    const shortened = { customArrangementSequence: ["Verse 1", "Chorus"] };

    expect([
      stepOf(
        [{ ...songItem("Mercy Road"), ...shortened }],
        NOTHING_REMOVED,
        back
      )?.inverse,
      stepOf(
        [{ ...songItem("Until the Dawn"), ...shortened }],
        NOTHING_REMOVED,
        back
      ),
    ]).toStrictEqual([{ ...back, order: ["Verse 1", "Chorus"] }, null]);
  });

  it("goes back to following the song's usual order, and forward again", () => {
    const follow = {
      kind: "order",
      itemId: "first",
      songId: "Mercy Road",
      order: [],
    } as const;
    const song = songItem("Mercy Road");

    expect([
      stepOf(
        [{ ...song, customArrangementSequence: ["Verse 1", "Chorus"] }],
        NOTHING_REMOVED,
        follow
      )?.inverse,
      stepOf(
        [{ ...song, customArrangementSequence: [] }],
        NOTHING_REMOVED,
        follow
      ),
    ]).toStrictEqual([{ ...follow, order: ["Verse 1", "Chorus"] }, null]);
  });

  it("skips a change to an item that has since gone", () => {
    const history = createPlanHistory();
    history.record({
      kind: "move",
      itemId: "welcome",
      order: ["prayer", "sermon", "welcome"],
    });
    history.record({ kind: "remove", itemId: "offering" });

    expect(take(history, "undo", plan)?.itemId).toBe("welcome");
  });

  it("restores a removed item only until the removal is final", () => {
    const history = createPlanHistory();
    history.record({
      kind: "move",
      itemId: "welcome",
      order: ["prayer", "sermon", "welcome"],
    });
    history.record({ kind: "restore", itemId: "offering" });
    history.record({ kind: "restore", itemId: "news" });
    history.endRestore("offering");

    expect(
      take(history, "undo", plan, new Set(["news"]))?.change
    ).toStrictEqual({
      kind: "restore",
      itemId: "news",
    });
    // The move came before a removal that can't be undone any more.
    expect(history.canUndo()).toBeFalsy();
  });

  it("puts a team's note back to its earlier words", () => {
    const history = createPlanHistory();
    const category = { id: "7", name: "Band" };
    history.record({
      kind: "note",
      note: { itemId: "prayer", category, content: "Pad under" },
    });

    const step = take(history, "undo", [
      planItem("prayer", {
        notes: [{ id: "1", category: "Band", content: "Pads out" }],
      }),
    ]);
    expect(step?.change).toMatchObject({ note: { content: "Pad under" } });
    expect(step?.inverse).toMatchObject({ note: { content: "Pads out" } });
  });

  it("puts a whole section back, and moves it again on redo", () => {
    const history = createPlanHistory();
    history.record({
      kind: "move",
      itemId: "message",
      order: ["worship", "song", "message", "sermon"],
      movedWith: ["sermon"],
    });

    const undone = take(
      history,
      "undo",
      planOf("message", "sermon", "worship", "song")
    );
    expect(undone?.itemId).toBe("message");
    const redone = take(
      history,
      "redo",
      planOf("worship", "song", "message", "sermon")
    );
    expect(redone?.change).toStrictEqual({
      kind: "move",
      itemId: "message",
      order: ["message", "sermon", "worship", "song"],
      movedWith: ["sermon"],
    });
  });

  it("sends a moved song to the same plan again on redo", () => {
    const history = createPlanHistory();
    const to = {
      serviceTypeId: "sunday",
      planId: "jan-10",
      timeId: null,
      dateLabel: "Jan 10",
    };
    history.record({ kind: "restore", itemId: "first", to });

    take(history, "undo", plan, new Set(["first"]));
    const again = take(history, "redo", [songItem("Goodness")]);

    expect(again?.change).toStrictEqual({
      kind: "remove",
      itemId: "first",
      to: {
        serviceTypeId: "sunday",
        planId: "jan-10",
        timeId: null,
        dateLabel: "Jan 10",
      },
    });
  });

  it("restores a removed section whole, and removes it whole again", () => {
    const history = createPlanHistory();
    history.record({
      kind: "restore",
      itemId: "welcome",
      removedWith: ["prayer", "sermon"],
    });

    take(history, "undo", [], new Set(["welcome", "prayer", "sermon"]));
    expect(take(history, "redo", plan)?.change).toStrictEqual({
      kind: "remove",
      itemId: "welcome",
      removedWith: ["prayer", "sermon"],
    });
  });

  it("can try a refused undo again", () => {
    const history = createPlanHistory();
    history.record({
      kind: "move",
      itemId: "welcome",
      order: ["prayer", "sermon", "welcome"],
    });
    const refused = take(history, "undo", plan);
    if (refused === null) {
      throw new Error("Expected a change to undo");
    }
    history.giveBack("undo", refused);

    expect(take(history, "redo", plan)).toBeNull();
    expect(take(history, "undo", plan)?.itemId).toBe("welcome");
  });
});

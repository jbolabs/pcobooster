import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
} from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { queryKeys } from "@/lib/query-keys";
import {
  NOTHING_SAVED,
  scheduleLeader,
  undoLeader,
} from "@/lib/schedule/schedule-leader";
import type { LeaderWrites } from "@/lib/schedule/schedule-leader";

const itemsKey = queryKeys.planItems("service-1", "plan-1");

const keyOf = (startingKey: string): KeyOption => ({
  id: `key-${startingKey}`,
  name: "",
  startingKey,
  endingKey: startingKey,
});

const arrangement: ArrangementOption = {
  id: "arrangement",
  name: "Default",
  sequence: [],
  length: null,
  bpm: null,
  meter: null,
  archived: false,
  keys: [keyOf("A"), keyOf("G")],
};

const songIn = (title: string, key: string | null): PlanItem => ({
  id: title,
  title,
  itemType: "song",
  sequence: 1,
  servicePosition: "during",
  length: 300,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: { id: title, title, author: "", themes: "", lastScheduledAt: null },
  arrangement: {
    id: "arrangement",
    name: "Default",
    sequence: [],
    length: null,
    bpm: null,
    meter: null,
    archivedAt: null,
  },
  key: key === null ? null : keyOf(key),
  layout: null,
});

const input = {
  slot: {
    serviceTypeId: "service-1",
    planId: "plan-1",
    teamId: "vocals",
    positionId: "lead",
    positionName: "Worship Leader",
  },
  person: { id: "micah", fullName: "Micah Delgado", photoThumbnailUrl: null },
};

const toG = (item: PlanItem) => ({
  item,
  change: { from: "A", to: "G", arrangement, key: keyOf("G") },
});

/** A plan in Planning Center: who is on it, and the key of each song. */
const setup = (
  items: readonly PlanItem[],
  refuse: { person?: Error; songs?: readonly string[]; removal?: boolean } = {}
) => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(itemsKey, items);
  const people = new Set<string>();
  const refusedSongs = new Set(refuse.songs);
  const writes: LeaderWrites = {
    addPerson: async ({ person }) => {
      await Promise.resolve();
      if (refuse.person !== undefined) {
        throw refuse.person;
      }
      people.add(person.id);
      return `on-plan-${person.id}`;
    },
    saveEdit: async (_slot, edit: PlanItemEdit) => {
      await Promise.resolve();
      if (refusedSongs.has(edit.item.id)) {
        throw new Error("Planning Center said no.");
      }
      queryClient.setQueryData<PlanItem[]>(itemsKey, (current = []) =>
        current.map((item) =>
          item.id === edit.item.id ? { ...item, key: edit.optimisticKey } : item
        )
      );
    },
    removePerson: async ({ person }) => {
      await Promise.resolve();
      if (refuse.removal === true) {
        throw new Error("Planning Center said no.");
      }
      people.delete(person.id);
    },
  };
  return {
    queryClient,
    writes,
    refusedSongs,
    plan: () => ({
      people: [...people],
      keys: (queryClient.getQueryData<PlanItem[]>(itemsKey) ?? []).map(
        ({ key }) => key?.startingKey ?? null
      ),
    }),
  };
};

const noSteps = () => {
  // These tests look at what is saved, not at the progress shown.
};

const anchor = songIn("Anchor", "A");
const kindle = songIn("Kindle", "A");
const both = [toG(anchor), toG(kindle)];

describe("scheduling a leader with their keys", () => {
  it("adds them first, then changes each key", async () => {
    const { queryClient, writes, plan } = setup([anchor, kindle]);
    const steps: string[] = [];

    await scheduleLeader(
      queryClient,
      input,
      both,
      NOTHING_SAVED,
      (step) => {
        steps.push(step);
      },
      writes
    );

    expect(steps).toStrictEqual(["person", "Anchor", "Kindle"]);
    expect(plan()).toStrictEqual({ people: ["micah"], keys: ["G", "G"] });
  });

  it("changes no key when they can't be added", async () => {
    const { queryClient, writes, plan } = setup([anchor, kindle], {
      person: new Error("Offline"),
    });

    const { saved, failures } = await scheduleLeader(
      queryClient,
      input,
      both,
      NOTHING_SAVED,
      noSteps,
      writes
    );

    expect(plan()).toStrictEqual({ people: [], keys: ["A", "A"] });
    expect(saved).toMatchObject({ isScheduled: false, edits: [] });
    expect([...failures.keys()]).toStrictEqual(["person"]);
  });

  it("changes the keys when someone else added them already", async () => {
    const { queryClient, writes, plan } = setup([anchor], {
      person: new AlreadyScheduled({ message: "Already on the plan" }),
    });

    const { saved } = await scheduleLeader(
      queryClient,
      input,
      [toG(anchor)],
      NOTHING_SAVED,
      noSteps,
      writes
    );

    expect(plan().keys).toStrictEqual(["G"]);
    // Undo must not take off someone this didn't add.
    expect(saved).toMatchObject({ isScheduled: true, planPersonId: null });
  });

  it("names the key that was refused, and saves only that one on a retry", async () => {
    const { queryClient, writes, refusedSongs, plan } = setup(
      [anchor, kindle],
      { songs: ["Anchor"] }
    );
    const first = await scheduleLeader(
      queryClient,
      input,
      both,
      NOTHING_SAVED,
      noSteps,
      writes
    );
    expect([...first.failures.keys()]).toStrictEqual(["Anchor"]);
    expect(plan()).toStrictEqual({ people: ["micah"], keys: ["A", "G"] });

    refusedSongs.clear();
    const steps: string[] = [];
    const second = await scheduleLeader(
      queryClient,
      input,
      [toG(anchor)],
      first.saved,
      (step) => {
        steps.push(step);
      },
      writes
    );

    expect(steps).toStrictEqual(["Anchor"]);
    expect(plan().keys).toStrictEqual(["G", "G"]);
    await undoLeader(queryClient, input, second.saved, writes);
    expect(plan()).toStrictEqual({ people: [], keys: ["A", "A"] });
  });
});

describe("undoing a scheduled leader", () => {
  it("leaves a key someone changed again since", async () => {
    const { queryClient, writes, plan } = setup([anchor, kindle]);
    const { saved } = await scheduleLeader(
      queryClient,
      input,
      both,
      NOTHING_SAVED,
      noSteps,
      writes
    );
    queryClient.setQueryData(itemsKey, [
      { ...anchor, key: keyOf("D") },
      { ...kindle, key: keyOf("G") },
    ]);

    await undoLeader(queryClient, input, saved, writes);

    expect(plan()).toStrictEqual({ people: [], keys: ["D", "A"] });
  });

  it("says which songs keep a first key, and when they are still on the plan", async () => {
    const keyless = songIn("Kindle", null);
    const { queryClient, writes, plan } = setup([anchor, keyless], {
      removal: true,
    });
    const { saved } = await scheduleLeader(
      queryClient,
      input,
      [toG(anchor), toG(keyless)],
      NOTHING_SAVED,
      noSteps,
      writes
    );

    const undone = await undoLeader(queryClient, input, saved, writes);

    expect(undone).toStrictEqual({ personStays: true, keysStay: ["Kindle"] });
    expect(plan()).toStrictEqual({ people: ["micah"], keys: ["A", "G"] });
  });
});

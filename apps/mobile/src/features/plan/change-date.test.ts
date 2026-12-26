import { setTimeout as delay } from "node:timers/promises";

import { makeProductClient } from "@pcobooster/client/product-client";
import { Conflict } from "@pcobooster/contracts/faults/conflict";
import {
  HALF_TRADED,
  ON_BOTH_DATES,
} from "@pcobooster/contracts/http/schedule";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { rosterAssignment } from "./assignment";
import { planReads } from "./reads";
import { PlanWriter } from "./writes";

const settle = async () => {
  await delay(20);
};

const guitar = { teamId: "2201", id: "3301" };

const onGuitar = (groups: TeamPositionGroup[] | undefined) =>
  groups
    ?.find(({ teamId }) => teamId === guitar.teamId)
    ?.positions.find(({ id }) => id === guitar.id);

const names = (groups: TeamPositionGroup[] | undefined) =>
  onGuitar(groups)?.filledPeople?.map(({ name }) => name);

/** Acoustic Guitar on two plans a week apart, each with its own writer. */
const setup = async (refusal?: Error) => {
  const { fetch, transport } = makeControlledFixture();
  const { handle } = transport;
  const requests: string[] = [];
  transport.handle = async (tag, input, options) => {
    if (tag.startsWith("schedule.")) {
      requests.push(tag);
      if (refusal !== undefined) {
        throw refusal;
      }
    }
    return await handle(tag, input, options);
  };
  const client = makeProductClient({
    url: "https://fixtures.invalid",
    client: "expo",
    credentials: "omit",
    fetch,
  });
  const cache = new QueryClient();
  const errors: string[] = [];
  const openPlan = async (planId: string) => {
    const ids = { serviceTypeId: "1101", planId };
    const read = planReads.groups({ client, scope: "test" }, ids);
    const position = onGuitar(await cache.query(read));
    if (position === undefined) {
      throw new Error("The fixture needs a guitar");
    }
    const people = position.filledPeople ?? [];
    return {
      position,
      people,
      assignment: rosterAssignment(ids, position, people[0]),
      writer: new PlanWriter(
        client,
        cache,
        "test",
        ids,
        ({ message }) => {
          errors.push(message);
        },
        () => {
          errors.push("an unexpected haptic");
        }
      ),
      /** On this screen. */
      shown: () => names(cache.getQueryData(read.queryKey)),
      /** In Planning Center. */
      saved: async () =>
        names(
          await client.run((api) =>
            api.catalog.teamPositions({ params: ids, query: {} })
          )
        ),
    };
  };
  const first = await openPlan("881261004");
  const second = await openPlan("881261011");
  const spot = { position: first.position, teamName: "Band" };
  return {
    first,
    second,
    requests,
    errors,
    move: () =>
      first.writer.changeDateWithUndo(first.assignment, spot, second.writer, {
        position: second.position,
        person: null,
      }),
    trade: () => {
      const [person] = second.people;
      return first.writer.changeDateWithUndo(
        first.assignment,
        spot,
        second.writer,
        {
          position: second.position,
          person: { ...person, personId: person.personId ?? person.id },
        }
      );
    },
  };
};

describe("trading dates", () => {
  it("shows both changes at once and saves them in one request once Undo ends", async () => {
    const { first, second, requests, errors, trade } = await setup();

    const held = trade();
    await settle();
    expect([first.shown(), second.shown()]).toStrictEqual([
      ["Micah Stone"],
      ["Robin Lane", "Frankie Turner"],
    ]);
    expect(requests).toStrictEqual([]);

    held.send();
    await settle();
    expect(requests).toStrictEqual(["schedule.trade"]);
    expect([await first.saved(), await second.saved()]).toStrictEqual([
      ["Micah Stone"],
      ["Robin Lane", "Frankie Turner"],
    ]);
    expect(errors).toStrictEqual([]);
  });

  it("puts both people back when it is undone, for good", async () => {
    const { first, second, trade } = await setup();

    const held = trade();
    held.undo();
    held.send();
    await settle();

    expect([first.shown(), second.shown()]).toStrictEqual([
      ["Frankie Turner"],
      ["Micah Stone", "Robin Lane"],
    ]);
    await expect(second.saved()).resolves.toStrictEqual([
      "Micah Stone",
      "Robin Lane",
    ]);
  });

  it("goes out before the next change to the other plan", async () => {
    const { second, requests, trade } = await setup();

    trade();
    await second.writer.remove({
      ...second.assignment,
      identity: { ...second.assignment.identity, personId: "4100105" },
      person: second.people[1],
    });

    expect(requests).toStrictEqual(["schedule.trade", "schedule.remove"]);
    await expect(second.saved()).resolves.toStrictEqual(["Frankie Turner"]);
  });

  it("puts both people back and says so once when Planning Center refuses", async () => {
    const { first, second, errors, trade } = await setup(
      new Conflict({ message: "No.", reason: "test" })
    );

    trade().send();
    await settle();

    expect([first.shown(), second.shown()]).toStrictEqual([
      ["Frankie Turner"],
      ["Micah Stone", "Robin Lane"],
    ]);
    expect(errors).toStrictEqual(["No."]);
  });

  it("keeps the first date when only that one was traded", async () => {
    const { first, second, errors, trade } = await setup(
      new Conflict({ message: "Only the first.", reason: HALF_TRADED })
    );

    trade().send();
    await settle();

    expect([first.shown(), second.shown()]).toStrictEqual([
      ["Micah Stone"],
      ["Micah Stone", "Robin Lane"],
    ]);
    expect(errors).toStrictEqual(["Only the first."]);
  });
});

describe("moving to an open date", () => {
  it("adds them there and takes them off here in one request", async () => {
    const { first, second, requests, errors, move } = await setup();

    const held = move();
    await settle();
    expect([first.shown(), second.shown()]).toStrictEqual([
      [],
      ["Micah Stone", "Robin Lane", "Frankie Turner"],
    ]);

    held.send();
    await settle();
    expect(requests).toStrictEqual(["schedule.assign"]);
    expect([await first.saved(), await second.saved()]).toStrictEqual([
      [],
      ["Micah Stone", "Robin Lane", "Frankie Turner"],
    ]);
    expect(errors).toStrictEqual([]);
  });

  it("puts them back when it is undone", async () => {
    const { first, second, move } = await setup();

    move().undo();
    await settle();

    expect([first.shown(), second.shown()]).toStrictEqual([
      ["Frankie Turner"],
      ["Micah Stone", "Robin Lane"],
    ]);
  });

  it("shows them on both dates when they couldn't be taken off the old one", async () => {
    const { first, second, errors, move } = await setup(
      new Conflict({ message: "Still on both.", reason: ON_BOTH_DATES })
    );

    move().send();
    await settle();

    expect([first.shown(), second.shown()]).toStrictEqual([
      ["Frankie Turner"],
      ["Micah Stone", "Robin Lane", "Frankie Turner"],
    ]);
    expect(errors).toStrictEqual(["Still on both."]);
  });
});

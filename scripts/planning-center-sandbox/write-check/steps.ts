import { Conflict } from "@pcobooster/contracts/faults/conflict";
import { servicesPermissionLevelSchema } from "@pcobooster/planning-center-models/access";
import { zonedWallTimeToUtcIso } from "@pcobooster/planning-center-models/calendar";
/**
 * The list: every change pcobooster makes in Planning Center, and the questions only a real
 * church can answer. A step makes its change through the product API, reads Planning Center
 * itself to see that it took, and puts it back. `answered` steps cannot fail on the answer:
 * they report what Planning Center did.
 */
import { isString } from "@pcobooster/planning-center-models/json";
import { Schema } from "effect";

import { sandboxOrganization } from "../api";
import { sandboxPeople, sandboxPositions, sandboxViewer } from "../roster";
import {
  assign,
  CheckFailureError,
  closeSpots,
  expectSame,
  MARK,
  member,
  openSpot,
  openSpots,
  planParams,
  planPath,
  releaseRequest,
  required,
  text,
  titlesInOrder,
  unassign,
} from "./church";
import type { CheckContext, Peek, WriteBody } from "./church";
import { relatedId, relatedIds } from "./guard";

export type StepResult =
  | { readonly kind: "passed" }
  | { readonly kind: "answered"; readonly answer: string }
  | { readonly kind: "skipped"; readonly reason: string };

export interface Step {
  readonly name: string;
  readonly run: (context: CheckContext) => Promise<StepResult>;
}

const passed: StepResult = { kind: "passed" };
const answered = (answer: string): StepResult => ({ kind: "answered", answer });
const skipped = (reason: string): StepResult => ({ kind: "skipped", reason });
const isOk = (status: number): boolean => status >= 200 && status < 300;
const minutes = (day: string, time: string): string =>
  zonedWallTimeToUtcIso(day, time, sandboxOrganization.timeZone);
const instant = (value: string): string => new Date(value).toISOString();

const renamePlan: Step = {
  name: "Rename a plan and its series",
  run: async (context) => {
    const { app, church } = context;
    const rename = async (title: string, seriesTitle: string) => {
      await app.run((api) =>
        api.catalog.updatePlan({
          params: planParams(context),
          payload: { title, seriesTitle },
        })
      );
      const plan = required(await church.get(planPath(context)), "plan");
      expectSame(plan.attributes.title, title, "Title");
      expectSame(plan.attributes.series_title ?? "", seriesTitle, "Series");
    };
    await rename(`${MARK}, renamed`, MARK);
    await rename(MARK, "");
    return passed;
  },
};

const planTimes: Step = {
  name: "Add, change and delete a time",
  run: async (context) => {
    const { app, church, place } = context;
    const params = planParams(context);
    const created = await app.run((api) =>
      api.planTimes.create({
        params,
        payload: {
          name: "Extra rehearsal",
          timeType: "rehearsal",
          startsAt: minutes(place.day, "07:00"),
          endsAt: minutes(place.day, "07:45"),
        },
      })
    );
    const times = `${planPath(context)}/plan_times`;
    const read = async () => {
      const found = await church.list(times);
      return found.find(({ id }) => id === created.id);
    };
    const added = required(await read(), "added time");
    expectSame(added.attributes.time_type, "rehearsal", "Kind of time");
    expectSame(
      instant(text(added, "starts_at")),
      instant(minutes(place.day, "07:00")),
      "Start"
    );
    const time = { ...params, planTimeId: created.id };
    await app.run((api) =>
      api.planTimes.update({
        params: time,
        payload: { name: "Sound check", startsAt: minutes(place.day, "07:15") },
      })
    );
    const changed = required(await read(), "changed time");
    expectSame(changed.attributes.name, "Sound check", "Name");
    expectSame(
      instant(text(changed, "starts_at")),
      instant(minutes(place.day, "07:15")),
      "New start"
    );
    await app.run((api) => api.planTimes.delete({ params: time }));
    const left = await read();
    expectSame(left?.id, null, "Deleted time");
    return passed;
  },
};

const timeAssignments: Step = {
  name: "Give a time to a team and one person",
  run: async (context) => {
    const { app, church, place } = context;
    const times = `${planPath(context)}/plan_times`;
    const [time] = await church.list(times);
    if (time === undefined) {
      return skipped("the new plan has no times");
    }
    const person = await assign(context, "riley", "Guitar");
    const update = async (
      payload: Parameters<typeof app.api.planTimes.update>[0]["payload"]
    ) =>
      await app.run((api) =>
        api.planTimes.update({
          params: { ...planParams(context), planTimeId: time.id },
          payload,
        })
      );
    const teams = async () => {
      const found = await church.list(times);
      const read = found.find(({ id }) => id === time.id);
      return relatedIds(required(read, "time"), "assigned_teams");
    };
    const teamsBefore = await teams();
    await update({ assignedTeamIds: [place.bandId] });
    expectSame(await teams(), [place.bandId], "Teams at the time");
    await update({ assignedTeamIds: teamsBefore });
    expectSame(await teams(), teamsBefore, "Teams put back");

    const isServing = async () =>
      relatedIds(
        required(await member(context, person), "scheduled person"),
        "times"
      ).includes(time.id);
    await update({ clearedPlanPersonIds: [person] });
    expectSame(await isServing(), false, "Person serves the time");
    await update({ assignedPlanPersonIds: [person] });
    expectSame(await isServing(), true, "Person serves the time");
    await unassign(context, "riley", person);
    return passed;
  },
};

const charts: Step = {
  name: "Save a chart, its tempo, meter, length and a key, and refuse to overwrite a newer one",
  run: async ({ app, church, scratch }) => {
    const [song] = scratch.songs;
    const created = await app.run((api) =>
      api.chordCharts.create({
        params: { songId: song.id },
        payload: { name: "Acoustic", chordChart: "", chordChartKey: null },
      })
    );
    const params = { songId: song.id, arrangementId: created.id };
    const save = async (baseUpdatedAt: string | null) =>
      await app.run((api) =>
        api.chordCharts.update({
          params,
          payload: {
            chordChart: "VERSE 1\n[G]Morning [C]comes",
            chordChartKey: "G",
            baseUpdatedAt,
          },
        })
      );
    await save(created.updatedAt);
    const path = `songs/${song.id}/arrangements/${created.id}`;
    const saved = required(await church.get(path), "arrangement");
    expectSame(
      saved.attributes.chord_chart,
      "VERSE 1\n[G]Morning [C]comes",
      "Chart"
    );
    expectSame(saved.attributes.chord_chart_key, "G", "Chart’s key");
    await app.run((api) =>
      api.chordCharts.updateDetails({
        params,
        payload: {
          name: "Acoustic",
          bpm: 68.5,
          meter: "6/8",
          length: 275,
          notes: "Capo 2\nStart soft",
          sequence: ["Verse 1", "Chorus", "Verse 2", "Chorus"],
        },
      })
    );
    await app.run((api) =>
      api.chordCharts.updateDetails({ params, payload: { length: 0 } })
    );
    const key = await app.run((api) =>
      api.chordCharts.addKey({ params, payload: { startingKey: "Bb" } })
    );
    const named = await app.run((api) =>
      api.chordCharts.renameKey({
        params: { ...params, keyId: key.id },
        payload: { name: "Jordan" },
      })
    );
    expectSame(named.name, "Jordan", "Key’s name");
    expectSame(named.startingKey, "Bb", "Key after naming it");
    const timed = required(await church.get(path), "arrangement");
    expectSame(timed.attributes.name, "Acoustic", "Arrangement’s name");
    expectSame(timed.attributes.bpm, 68.5, "Tempo");
    expectSame(timed.attributes.meter, "6/8", "Meter");
    expectSame(
      timed.attributes.sequence,
      ["Verse 1", "Chorus", "Verse 2", "Chorus"],
      "Sequence"
    );
    expectSame(timed.attributes.notes, "Capo 2\nStart soft", "Notes");
    expectSame(timed.attributes.length ?? 0, 0, "Cleared length");
    expectSame(key.startingKey, "Bb", "New key");
    try {
      await save("2000-01-01T00:00:00Z");
    } catch (error) {
      if (error instanceof Conflict) {
        return passed;
      }
      throw error;
    }
    throw new CheckFailureError(
      "An edit of an old chart was saved over a newer one"
    );
  },
};

const songCredits: Step = {
  name: "Rename a song, change its credits and hide it, then put it all back",
  run: async ({ app, church, scratch }) => {
    const [song] = scratch.songs;
    const params = { songId: song.id };
    const path = `songs/${song.id}`;
    const { title } = required(await church.get(path), "song").attributes;
    if (!isString(title)) {
      throw new CheckFailureError("The song has no title");
    }
    await app.run((api) =>
      api.chordCharts.updateSong({
        params,
        payload: {
          title: "Renamed song",
          author: "Jo Writer",
          copyright: "2026 Example Music",
        },
      })
    );
    const renamed = required(await church.get(path), "song").attributes;
    expectSame(renamed.title, "Renamed song", "Title");
    expectSame(renamed.author, "Jo Writer", "Author");
    expectSame(renamed.copyright, "2026 Example Music", "Copyright");
    await app.run((api) =>
      api.chordCharts.updateSong({
        params,
        payload: { title, author: "", copyright: "" },
      })
    );
    const after = required(await church.get(path), "song").attributes;
    expectSame(after.title, title, "Title put back");
    expectSame(after.author ?? "", "", "Cleared author");
    const isHidden = async (hidden: boolean) => {
      await app.run((api) =>
        api.chordCharts.updateSong({ params, payload: { hidden } })
      );
      const { attributes } = required(await church.get(path), "song");
      return attributes.hidden;
    };
    expectSame(await isHidden(true), true, "Hidden");
    expectSame(await isHidden(false), false, "Shown again");
    return passed;
  },
};

const songFiles: Step = {
  name: "Add a file and a link to a song for every key, and remove them",
  run: async ({ app, church, scratch }) => {
    const [song] = scratch.songs;
    const params = { songId: song.id, arrangementId: song.arrangementId };
    const path = `songs/${song.id}/arrangements/${song.arrangementId}/attachments`;
    const added = await app.run((api) =>
      api.songs.addAttachment({
        params,
        query: { filename: "Lead sheet.txt", contentType: "text/plain" },
        payload: new TextEncoder().encode("Verse 1"),
      })
    );
    const link = await app.run((api) =>
      api.songs.addLink({
        params,
        payload: { url: "https://example.com/demo", name: "Demo" },
      })
    );
    expectSame(link.linkUrl, "https://example.com/demo", "Link");
    const names = async () => {
      const files = await church.list(path);
      return files
        .flatMap(({ attributes: { filename } }) =>
          filename === "Lead sheet.txt" || filename === "Demo" ? [filename] : []
        )
        .toSorted();
    };
    expectSame(await names(), ["Demo", "Lead sheet.txt"], "Files");
    const remove = async (attachmentId: string) => {
      await app.run((api) =>
        api.songs.removeAttachment({
          params: { ...params, attachmentId },
          query: {},
        })
      );
    };
    await remove(added.id);
    await remove(link.id);
    expectSame(await names(), [], "Files after removing it");
    return passed;
  },
};

const linkAddresses: Step = {
  name: "Where does Planning Center keep a link’s address?",
  run: async ({ church, scratch }) => {
    const [song] = scratch.songs;
    const path = `songs/${song.id}/arrangements/${song.arrangementId}/attachments`;
    const found: string[] = [];
    for (const [filename, link] of [
      ["Plain", "https://example.com/demo"],
      ["Video", "https://www.youtube.com/watch?v=jNQXAC9IVRw"],
    ] as const) {
      // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
      const { status: code, data } = await church.write("POST", path, {
        type: "Attachment",
        attributes: { remote_link: link, filename },
      });
      if (data === null) {
        found.push(`${filename}: refused (${code})`);
      } else {
        // eslint-disable-next-line no-await-in-loop -- As above.
        const opened = await church.write("POST", `${path}/${data.id}/open`, {
          type: "AttachmentActivity",
        });
        const facts = [
          text(data, "pco_type"),
          `remote_link ${text(data, "remote_link") || "empty"}`,
          `linked_url ${text(data, "linked_url") || "empty"}`,
          `open (${opened.status}) ${opened.data === null ? "nothing" : text(opened.data, "attachment_url") || "empty"}`,
        ];
        found.push(`${filename}: ${facts.join(", ")}`);
        // eslint-disable-next-line no-await-in-loop -- As above.
        await church.write("DELETE", `${path}/${data.id}`);
      }
    }
    return answered(`${found.join(". ")}.`);
  },
};

const runSheet: Step = {
  name: "Add, edit, move, delete and bring back items",
  run: async (context) => {
    const { app, church, scratch } = context;
    const params = planParams(context);
    const header = await app.run((api) =>
      api.planItems.create({
        params,
        payload: { itemType: "header", title: "Worship" },
      })
    );
    const welcome = await app.run((api) =>
      api.planItems.create({
        params,
        payload: { itemType: "item", title: "Welcome", length: 120 },
      })
    );
    const song = await app.run((api) =>
      api.planItems.create({
        params,
        payload: { songId: scratch.songs[0].id },
      })
    );
    const { songs } = scratch;
    const items = `${planPath(context)}/items`;
    const addedSong = required(
      await church.get(`${items}/${song.id}`),
      "added song"
    );
    expectSame(addedSong.attributes.item_type, "song", "Kind of item");
    expectSame(relatedId(addedSong, "song"), songs[0].id, "Song");
    expectSame(
      relatedId(addedSong, "arrangement"),
      songs[0].arrangementId,
      "Arrangement"
    );

    await app.run((api) =>
      api.planItems.update({
        params: { ...params, itemId: welcome.id },
        payload: {
          title: "Welcome and news",
          length: 180,
          description: "From the front",
        },
      })
    );
    const edited = required(
      await church.get(`${items}/${welcome.id}`),
      "edited item"
    );
    expectSame(
      [
        edited.attributes.title,
        edited.attributes.length,
        edited.attributes.description,
      ],
      ["Welcome and news", 180, "From the front"],
      "Edited item"
    );

    const songTitle = `${MARK}, song A`;
    await app.run((api) =>
      api.planItems.reorder({
        params,
        payload: { sequence: [welcome.id, header.id, song.id] },
      })
    );
    expectSame(
      await titlesInOrder(context, scratch.planId),
      ["Welcome and news", "Worship", songTitle],
      "Order"
    );

    await app.run((api) =>
      api.planItems.delete({ params: { ...params, itemId: header.id } })
    );
    expectSame(
      await titlesInOrder(context, scratch.planId),
      ["Welcome and news", songTitle],
      "Order after deleting"
    );
    const back = await app.run((api) =>
      api.planItems.create({
        params,
        payload: { itemType: "header", title: "Worship" },
      })
    );
    await app.run((api) =>
      api.planItems.reorder({
        params,
        payload: { sequence: [back.id, welcome.id, song.id] },
      })
    );
    expectSame(
      await titlesInOrder(context, scratch.planId),
      ["Worship", "Welcome and news", songTitle],
      "Order after Undo"
    );
    return passed;
  },
};

const songItem = async (context: CheckContext) => {
  const items = await context.church.list(`${planPath(context)}/items`);
  return required(
    items.find(({ attributes }) => attributes.item_type === "song"),
    "song on the plan"
  );
};

const teamNote: Step = {
  name: "Write, change and clear a team note",
  run: async (context) => {
    const { app, church, place } = context;
    const [category] = await app.run((api) =>
      api.planItems.noteCategories({
        params: { serviceTypeId: place.serviceTypeId },
      })
    );
    if (category === undefined) {
      return skipped("the service type has no item note categories");
    }
    const { id: itemId } = await songItem(context);
    const set = async (content: string, expected: readonly string[]) => {
      await app.run((api) =>
        api.planItems.setNote({
          params: {
            ...planParams(context),
            itemId,
            categoryId: category.id,
          },
          payload: { content },
        })
      );
      const notes = await church.list(
        `${planPath(context)}/items/${itemId}/item_notes`
      );
      expectSame(
        notes.map(({ attributes }) => attributes.content),
        [...expected],
        "Notes"
      );
    };
    await set("Quiet start", ["Quiet start"]);
    await set("Loud start", ["Loud start"]);
    await set("", []);
    return passed;
  },
};

const status: Step = {
  name: "Schedule someone, set every answer, unschedule them",
  run: async (context) => {
    const { app } = context;
    const id = await assign(context, "morgan", "Keys");
    for (const next of ["C", "D", "U"] as const) {
      // eslint-disable-next-line no-await-in-loop -- Each answer replaces the last.
      await app.run((api) =>
        api.schedule.updateStatus({
          params: { planPersonId: id },
          payload: {
            ...planParams(context),
            personId: sandboxPeople.morgan,
            status: next,
          },
        })
      );
      // eslint-disable-next-line no-await-in-loop -- Reads the answer just set.
      const person = await member(context, id);
      expectSame(person?.attributes.status, next, "Status");
    }
    await unassign(context, "morgan", id);
    return passed;
  },
};

const personTimes: Step = {
  name: "Choose which times someone serves",
  run: async (context) => {
    const { app, church } = context;
    const [first, second] = await church.list(
      `${planPath(context)}/plan_times`
    );
    if (first === undefined || second === undefined) {
      return skipped("the new plan has fewer than two times");
    }
    const id = await assign(context, "riley", "Guitar");
    const choose = async (planTimeIds: string[]) => {
      await app.run((api) =>
        api.planPeople.updateTimes({
          params: { ...planParams(context), planPersonId: id },
          payload: { personId: sandboxPeople.riley, planTimeIds },
        })
      );
      const person = required(await member(context, id), "scheduled person");
      expectSame(relatedIds(person, "times"), planTimeIds.toSorted(), "Times");
    };
    await choose([first.id]);
    await choose([first.id, second.id]);
    await unassign(context, "riley", id);
    return passed;
  },
};

const adjustSpots: Step = {
  name: "Add and remove open spots",
  run: async (context) => {
    const { app, place } = context;
    await closeSpots(context, "Vocals");
    const adjust = async (change: "add" | "remove", expected: number) => {
      const { openCount } = await app.run((api) =>
        api.neededPositions.adjust({
          params: planParams(context),
          payload: { teamId: place.bandId, positionName: "Vocals", change },
        })
      );
      expectSame(openCount, expected, "Open spots pcobooster reports");
      expectSame(await openSpots(context, "Vocals"), expected, "Open spots");
    };
    await adjust("add", 1);
    await adjust("add", 2);
    await adjust("remove", 1);
    await adjust("remove", 0);
    return passed;
  },
};

const openUsualSpots: Step = {
  name: "Open spots for several positions at once, then take them back",
  run: async (context) => {
    const { app, place } = context;
    await closeSpots(context, "Vocals");
    await closeSpots(context, "Keys");
    const open = async () =>
      await app.run((api) =>
        api.neededPositions.open({
          params: planParams(context),
          payload: {
            positions: [
              {
                teamId: place.bandId,
                positionId: sandboxPositions.vocals,
                positionName: "Vocals",
                quantity: 3,
              },
              {
                teamId: place.bandId,
                positionId: sandboxPositions.keys,
                positionName: "Keys",
                quantity: 1,
              },
            ],
          },
        })
      );
    const { opened, failedPositionIds } = await open();
    expectSame(failedPositionIds, [], "Positions not opened");
    expectSame(await openSpots(context, "Vocals"), 3, "Open Vocals spots");
    expectSame(await openSpots(context, "Keys"), 1, "Open Keys spots");
    const again = await open();
    expectSame(again.opened.length, 0, "Positions opened a second time");
    await app.run((api) =>
      api.neededPositions.close({
        params: planParams(context),
        payload: { neededPositionIds: opened.map(({ id }) => id) },
      })
    );
    expectSame(await openSpots(context, "Vocals"), 0, "Vocals spots left");
    expectSame(await openSpots(context, "Keys"), 0, "Keys spots left");
    return passed;
  },
};

const answerRequests: Step = {
  name: "Accept a request, and decline one with a reason",
  run: async (context) => {
    const { app } = context;
    for (const [answer, expected] of [
      ["accept", "C"],
      ["decline", "D"],
    ] as const) {
      const reason = answer === "decline" ? "Away that day" : undefined;
      // eslint-disable-next-line no-await-in-loop -- One person cannot hold both at once.
      const id = await assign(context, "jake", "Keys");
      // eslint-disable-next-line no-await-in-loop -- As above.
      await releaseRequest(context, "jake", id);
      // eslint-disable-next-line no-await-in-loop -- As above.
      await app.run((api) =>
        api.mySchedule.answer({
          params: { scheduleId: id },
          payload: { ...planParams(context), answer, reason },
        })
      );
      // eslint-disable-next-line no-await-in-loop -- As above.
      const plan = required(await member(context, id), "answered request");
      expectSame(plan.attributes.status, expected, "Answer");
      if (reason !== undefined) {
        expectSame(plan.attributes.decline_reason, reason, "Reason");
      }
      // eslint-disable-next-line no-await-in-loop -- As above.
      await unassign(context, "jake", id);
    }
    return passed;
  },
};

const blockDays: Step = {
  name: "Block a day, which declines that day’s request, and unblock it",
  run: async (context) => {
    const { app, church, place } = context;
    const request = await assign(context, "jake", "Keys");
    await releaseRequest(context, "jake", request);
    const blockout = await app.run((api) =>
      api.mySchedule.addBlockout({
        payload: {
          startDay: place.day,
          endDay: place.day,
          reason: `${MARK}, away`,
        },
      })
    );
    const path = `people/${sandboxPeople.jake}/blockouts`;
    const saved = required(
      await church.get(`${path}/${blockout.id}`),
      "blockout"
    );
    expectSame(
      [
        instant(text(saved, "starts_at")),
        instant(text(saved, "ends_at")),
        saved.attributes.share ?? null,
      ],
      [
        instant(minutes(place.day, "00:00")),
        new Date(
          Date.parse(minutes(place.day, "23:59")) + 59_000
        ).toISOString(),
        false,
      ],
      "Blocked day"
    );
    const declined = await member(context, request);
    expectSame(declined?.attributes.status, "D", "That day’s request");
    await app.run((api) =>
      api.mySchedule.removeBlockout({ params: { blockoutId: blockout.id } })
    );
    const left = await church.list(path);
    expectSame(
      left.some(({ id }) => id === blockout.id),
      false,
      "Blockout still there"
    );
    await unassign(context, "jake", request);
    return passed;
  },
};

const copyPlan: Step = {
  name: "Copy a plan’s order into a new one, with nobody scheduled",
  run: async (context) => {
    const { app, church, place, scratch } = context;
    const person = await assign(context, "morgan", "Keys");
    const copy = await app.run((api) =>
      api.catalog.createPlan({
        params: { serviceTypeId: place.serviceTypeId },
        payload: {
          date: place.copyDay,
          source: { kind: "plan", id: scratch.planId },
        },
      })
    );
    expectSame(
      await titlesInOrder(context, copy.id),
      await titlesInOrder(context, scratch.planId),
      "Copied order"
    );
    const people = await church.list(
      `service_types/${place.serviceTypeId}/plans/${copy.id}/team_members`
    );
    expectSame(people.length, 0, "People on the copy");
    await unassign(context, "morgan", person);
    return passed;
  },
};

const undoNewPlan: Step = {
  name: "Undo a plan that was just made",
  run: async ({ app, church, place }) => {
    const params = { serviceTypeId: place.serviceTypeId };
    const plan = await app.run((api) =>
      api.catalog.createPlan({ params, payload: { date: place.copyDay } })
    );
    await app.run((api) =>
      api.catalog.deleteNewPlan({ params: { ...params, planId: plan.id } })
    );
    const left = await church.list(
      `service_types/${place.serviceTypeId}/plans`
    );
    expectSame(
      left.some(({ id }) => id === plan.id),
      false,
      "Plan still there"
    );
    return passed;
  },
};

const templatePlan: Step = {
  name: "Make a plan from a template",
  run: async ({ app, church, place }) => {
    const params = { serviceTypeId: place.serviceTypeId };
    const [template] = await app.run((api) =>
      api.catalog.planTemplates({ params })
    );
    if (template === undefined) {
      return skipped("the service type has no templates");
    }
    const source = await church.list(
      `service_types/${place.serviceTypeId}/plan_templates/${template.id}/items`
    );
    const plan = await app.run((api) =>
      api.catalog.createPlan({
        params,
        payload: {
          date: place.templateDay,
          source: { kind: "template", id: template.id },
        },
      })
    );
    const path = `service_types/${place.serviceTypeId}/plans/${plan.id}`;
    // Named at once, so an interrupted run’s leftovers can be recognized.
    await church.write("PATCH", path, {
      type: "Plan",
      attributes: { title: MARK, reminders_disabled: true },
    });
    const items = await church.list(`${path}/items`);
    expectSame(items.length, source.length, "Items copied");
    return passed;
  },
};

const requestDelay: Step = {
  name: "How soon can someone answer a new request?",
  run: async (context) => {
    const { church } = context;
    const id = await assign(context, "jake", "Keys");
    const path = `people/${sandboxPeople.jake}/schedules/${id}/accept`;
    const body = { type: "Schedule", attributes: {} };
    const added = required(await member(context, id), "new request");
    const { status: early } = await church.write("POST", path, body);
    if (isOk(early)) {
      await unassign(context, "jake", id);
      return answered("At once.");
    }
    const seconds = await releaseRequest(context, "jake", id);
    const { status: later } = await church.write("POST", path, body);
    await unassign(context, "jake", id);
    return answered(
      `Answering at once: ${early}. Waiting for its email: ${JSON.stringify(added.attributes.prepare_notification ?? null)}. Once released, in their schedule after ${seconds} s, answering then: ${later}.`
    );
  },
};

const spotTime: Step = {
  name: "Can an open spot be for one time only?",
  run: async (context) => {
    const { church, place } = context;
    const [time] = await church.list(`${planPath(context)}/plan_times`);
    const link = {
      time: { data: { type: "PlanTime", id: required(time, "time").id } },
    };
    const spots = `${planPath(context)}/needed_positions`;
    await closeSpots(context, "Vocals");
    await openSpot(context, "Vocals");
    const [spot] = await church.list(spots);
    const moved = await church.write(
      "PATCH",
      `${spots}/${required(spot, "open spot").id}`,
      { type: "NeededPosition", relationships: link }
    );
    await closeSpots(context, "Vocals");
    const added = await church.write("POST", spots, {
      type: "NeededPosition",
      attributes: { quantity: 1 },
      relationships: {
        ...link,
        team: { data: { type: "Team", id: place.bandId } },
        team_position: {
          data: { type: "TeamPosition", id: sandboxPositions.vocals },
        },
      },
    });
    const got =
      added.data === null
        ? "none"
        : `for ${text(added.data, "scheduled_to") || "nothing"}, time ${relatedId(added.data, "time") === undefined ? "missing" : "set"}`;
    await closeSpots(context, "Vocals");
    return answered(
      `On a team that serves the whole plan: giving a spot a time answered ${moved.status}; adding a spot with a time answered ${added.status} (${got}).`
    );
  },
};

const spotsAfterRemoval: Step = {
  name: "Does unscheduling someone reopen their spot?",
  run: async (context) => {
    await closeSpots(context, "Keys");
    const opened = await openSpot(context, "Keys");
    if (!isOk(opened)) {
      return answered(
        `Not known. The API would not open a named spot (${opened}); add one Keys spot by hand and try again.`
      );
    }
    const before = await openSpots(context, "Keys");
    const id = await assign(context, "morgan", "Keys");
    const filled = await openSpots(context, "Keys");
    await unassign(context, "morgan", id);
    const after = await openSpots(context, "Keys");
    let verdict = after === before ? "Yes" : "No";
    if (filled === before) {
      verdict = "It never closes";
    }
    let restored = "";
    if (after < before) {
      const reopened = await openSpot(context, "Keys");
      restored =
        (await openSpots(context, "Keys")) === before
          ? " The API can put it back by name, so Undo could."
          : ` The API could not put it back (${reopened}).`;
    }
    await closeSpots(context, "Keys");
    return answered(
      `${verdict}. Open Keys spots: ${before}, ${filled} once scheduled, ${after} once removed.${restored}`
    );
  },
};

const movePosition: Step = {
  name: "Can someone move to another position on the same plan?",
  run: async (context) => {
    await closeSpots(context, "Guitar");
    await openSpot(context, "Guitar");
    const id = await assign(context, "avery", "Vocals");
    const before = await openSpots(context, "Guitar");
    await context.app.run((api) =>
      api.schedule.move({
        params: { planPersonId: id },
        payload: {
          ...planParams(context),
          personId: sandboxPeople.avery,
          teamId: context.place.bandId,
          positionName: "Guitar",
        },
      })
    );
    const moved = required(await member(context, id), "moved person");
    const after = await openSpots(context, "Guitar");
    await unassign(context, "avery", id);
    await closeSpots(context, "Guitar");
    return answered(
      `Now on ${text(moved, "team_position_name")}, keeping their answer (${text(moved, "status")}). Open Guitar spots went from ${before} to ${after}.`
    );
  },
};

/** The scratch plan copied to the next day, for steps that need two dates. */
const secondPlan = async (context: CheckContext): Promise<CheckContext> => {
  const { app, church, place, scratch } = context;
  const { id: planId } = await app.run((api) =>
    api.catalog.createPlan({
      params: { serviceTypeId: place.serviceTypeId },
      payload: {
        date: place.copyDay,
        source: { kind: "plan", id: scratch.planId },
      },
    })
  );
  const second: CheckContext = { ...context, scratch: { ...scratch, planId } };
  // Named at once, so an interrupted run’s leftovers can be recognized.
  await church.write("PATCH", planPath(second), {
    type: "Plan",
    attributes: { title: MARK, reminders_disabled: true },
  });
  return second;
};

const changeDate: Step = {
  name: "Move someone to another date",
  run: async (context) => {
    const { app, church, scratch } = context;
    const other = await secondPlan(context);
    const id = await assign(context, "morgan", "Keys");
    const { data } = await app.run((api) =>
      api.schedule.assign({
        params: planParams(other),
        payload: {
          personId: sandboxPeople.morgan,
          teamId: context.place.bandId,
          positionId: sandboxPositions.keys,
          oneOff: false,
          leaves: { planId: scratch.planId, planPersonId: id },
        },
      })
    );
    const left = await church.list(`${planPath(context)}/team_members`);
    expectSame(left.length, 0, "People on the old date");
    const added = required(await member(other, data.id), "moved person");
    expectSame(relatedId(added, "person"), sandboxPeople.morgan, "Person");
    await unassign(other, "morgan", data.id);
    await closeSpots(context, "Keys");
    return passed;
  },
};

const replacePerson: Step = {
  name: "Put someone in another person’s place",
  run: async (context) => {
    const { app, church } = context;
    await closeSpots(context, "Keys");
    await openSpot(context, "Keys");
    const morgan = await assign(context, "morgan", "Keys");
    const { data } = await app.run((api) =>
      api.schedule.assign({
        params: planParams(context),
        payload: {
          personId: sandboxPeople.jake,
          teamId: context.place.bandId,
          positionId: sandboxPositions.keys,
          oneOff: false,
          replaces: { planPersonId: morgan, personId: sandboxPeople.morgan },
        },
      })
    );
    const people = await church.list(`${planPath(context)}/team_members`);
    expectSame(
      people.map((row) => relatedId(row, "person") ?? null),
      [sandboxPeople.jake],
      "People after replacing"
    );
    expectSame(await openSpots(context, "Keys"), 0, "Open spots left");
    await unassign(context, "jake", data.id);
    await closeSpots(context, "Keys");
    return passed;
  },
};

const shareSeries: Step = {
  name: "Put one series on two plans, then take it off one",
  run: async (context) => {
    const { app, church } = context;
    const other = await secondPlan(context);
    const plans = [context, other];
    const setSeries = async (at: CheckContext, seriesTitle: string) => {
      await app.run((api) =>
        api.catalog.updatePlan({
          params: planParams(at),
          payload: { seriesTitle },
        })
      );
    };
    const read = async () => {
      const found = [];
      for (const at of plans) {
        // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
        found.push(required(await church.get(planPath(at)), "plan"));
      }
      return found;
    };
    for (const at of plans) {
      // eslint-disable-next-line no-await-in-loop -- As above.
      await setSeries(at, MARK);
    }
    const named = await read();
    expectSame(
      named.map((plan) => text(plan, "series_title")),
      [MARK, MARK],
      "Series"
    );
    expectSame(
      named.map((plan) => text(plan, "title")),
      [MARK, MARK],
      "Titles, which were not sent"
    );
    const [first, second] = named.map((plan) => relatedId(plan, "series"));
    await setSeries(other, "");
    const left = await read();
    await setSeries(context, "");
    expectSame(
      left.map((plan) => text(plan, "series_title")),
      [MARK, ""],
      "Series once taken off one"
    );
    if (first === undefined || second === undefined) {
      return answered(
        "Both names took. Planning Center lists no series record."
      );
    }
    return answered(
      first === second
        ? "Both names took, as one series."
        : "Both names took, but as two series with the same name."
    );
  },
};

const repeatTime: Step = {
  name: "Put a team’s time on another plan, then change only its hours",
  run: async (context) => {
    const { app, church, place } = context;
    const other = await secondPlan(context);
    const params = planParams(other);
    const hours = (start: string, end: string) => ({
      startsAt: minutes(place.copyDay, start),
      endsAt: minutes(place.copyDay, end),
    });
    const { id } = await app.run((api) =>
      api.planTimes.create({
        params,
        payload: {
          ...hours("07:00", "07:45"),
          name: "Band rehearsal",
          timeType: "rehearsal",
          assignedTeamIds: [place.bandId],
          assignedPositionIds: [],
        },
      })
    );
    const expectTime = async (start: string, end: string) => {
      const times = await church.list(`${planPath(other)}/plan_times`);
      const time = required(
        times.find((row) => row.id === id),
        "repeated time"
      );
      const { startsAt, endsAt } = hours(start, end);
      expectSame(
        [
          text(time, "name"),
          instant(text(time, "starts_at")),
          instant(text(time, "ends_at")),
        ],
        ["Band rehearsal", instant(startsAt), instant(endsAt)],
        "Time"
      );
      expectSame(
        relatedIds(time, "assigned_teams"),
        [place.bandId],
        "Teams at the time"
      );
    };
    await expectTime("07:00", "07:45");
    await app.run((api) =>
      api.planTimes.update({
        params: { ...params, planTimeId: id },
        payload: hours("07:15", "08:00"),
      })
    );
    await expectTime("07:15", "08:00");
    return passed;
  },
};

const tradeDates: Step = {
  name: "Trade two people’s dates",
  run: async (context) => {
    const { app, church, place, scratch } = context;
    const other = await secondPlan(context);
    const morgan = await assign(context, "morgan", "Keys");
    const jake = await assign(other, "jake", "Keys");
    await app.run((api) =>
      api.schedule.trade({
        params: { serviceTypeId: place.serviceTypeId },
        payload: {
          teamId: place.bandId,
          positionName: "Keys",
          first: {
            planId: scratch.planId,
            personId: sandboxPeople.jake,
            positionId: sandboxPositions.keys,
            replaces: { planPersonId: morgan, personId: sandboxPeople.morgan },
          },
          second: {
            planId: other.scratch.planId,
            personId: sandboxPeople.morgan,
            positionId: sandboxPositions.keys,
            replaces: { planPersonId: jake, personId: sandboxPeople.jake },
          },
        },
      })
    );
    for (const [at, person] of [
      [context, "jake"],
      [other, "morgan"],
    ] as const) {
      // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
      const people = await church.list(`${planPath(at)}/team_members`);
      const [added] = people;
      expectSame(
        people.map((row) => relatedId(row, "person") ?? null),
        [sandboxPeople[person]],
        "People after the trade"
      );
      // eslint-disable-next-line no-await-in-loop -- As above.
      await unassign(at, person, required(added, "traded person").id);
      // eslint-disable-next-line no-await-in-loop -- As above.
      await closeSpots(at, "Keys");
    }
    return passed;
  },
};

const swapPeople: Step = {
  name: "Can one request put a different person in a spot?",
  run: async (context) => {
    const id = await assign(context, "morgan", "Keys");
    const { status: code } = await context.church.write(
      "PATCH",
      `${planPath(context)}/team_members/${id}`,
      { type: "PlanPerson", attributes: { person_id: sandboxPeople.jake } }
    );
    const now = required(await member(context, id), "scheduled person");
    await context.app.run((api) =>
      api.schedule.remove({
        params: { planPersonId: id },
        query: planParams(context),
      })
    );
    return relatedId(now, "person") === sandboxPeople.jake
      ? answered("Yes, so a swap is two requests with nobody taken off.")
      : answered(
          `No (${code}). A swap has to take both people off and add them again, which loses their answers.`
        );
  },
};

const swapSong: Step = {
  name: "Can a song be swapped in place?",
  run: async (context) => {
    const { app, church, scratch } = context;
    const before = await songItem(context);
    const [from, to] = scratch.songs;
    const change = async ({ id, arrangementId }: typeof from) => {
      await app.run((api) =>
        api.planItems.update({
          params: { ...planParams(context), itemId: before.id },
          payload: { songId: id, arrangementId },
        })
      );
      return required(
        await church.get(`${planPath(context)}/items/${before.id}`),
        "swapped item"
      );
    };
    const after = await change(to);
    if (relatedId(after, "song") !== to.id) {
      return answered("No. The item kept its first song.");
    }
    const details = [
      ["title", after.attributes.title === `${MARK}, song B`],
      ["arrangement", relatedId(after, "arrangement") === to.arrangementId],
      [
        "place in the order",
        after.attributes.sequence === before.attributes.sequence,
      ],
    ] as const;
    const wrong = details.flatMap(([name, right]) => (right ? [] : [name]));
    await change(from);
    return answered(
      wrong.length === 0
        ? "Yes. Title and arrangement follow, and it keeps its place."
        : `Partly. The song changes, but not its ${wrong.join(" or ")}.`
    );
  },
};

const songDetails: Step = {
  name: "Add a song with its own key, length, order and details, then swap it",
  run: async (context) => {
    const { app, church, scratch } = context;
    const params = planParams(context);
    const [from, to] = scratch.songs;
    const addKey = async (song: typeof from, startingKey: string) => {
      const { data } = await church.write(
        "POST",
        `songs/${song.id}/arrangements/${song.arrangementId}/keys`,
        {
          type: "Key",
          attributes: { name: "Usual", starting_key: startingKey },
        }
      );
      return required(data, "new key").id;
    };
    const firstKey = await addKey(from, "G");
    const secondKey = await addKey(to, "A");
    // What moving a song to another day sends.
    const { id } = await app.run((api) =>
      api.planItems.create({
        params,
        payload: {
          title: `${MARK}, moved`,
          description: "Quiet start",
          htmlDetails: "<p>Quiet start</p>",
          songId: from.id,
          arrangementId: from.arrangementId,
          keyId: firstKey,
          selectedLayoutId: null,
          length: 245,
          customArrangementSequence: ["Verse 1", "Verse 2"],
        },
      })
    );
    const expectSong = async (
      song: typeof from,
      keyId: string,
      title: string,
      length: number,
      sequence: string[]
    ) => {
      const item = required(
        await church.get(`${planPath(context)}/items/${id}`),
        "song"
      );
      expectSame(
        {
          song: relatedId(item, "song") ?? null,
          arrangement: relatedId(item, "arrangement") ?? null,
          key: relatedId(item, "key") ?? null,
          title: text(item, "title"),
          length: item.attributes.length ?? null,
          sequence: item.attributes.custom_arrangement_sequence ?? null,
          description: text(item, "description").trim(),
        },
        {
          song: song.id,
          arrangement: song.arrangementId,
          key: keyId,
          title,
          length,
          sequence,
          description: "Quiet start",
        },
        "Song on the plan"
      );
    };
    await expectSong(from, firstKey, `${MARK}, moved`, 245, [
      "Verse 1",
      "Verse 2",
    ]);
    // What swapping in a song sends: the last one’s order must not stay.
    await app.run((api) =>
      api.planItems.update({
        params: { ...params, itemId: id },
        payload: {
          songId: to.id,
          title: `${MARK}, swapped`,
          arrangementId: to.arrangementId,
          keyId: secondKey,
          length: 300,
          customArrangementSequence: [],
        },
      })
    );
    await expectSong(to, secondKey, `${MARK}, swapped`, 300, []);
    // The order alone, as changing it for one plan sends it, leaves the rest as it was.
    await app.run((api) =>
      api.planItems.update({
        params: { ...params, itemId: id },
        payload: { customArrangementSequence: ["Verse 2", "Verse 1"] },
      })
    );
    await expectSong(to, secondKey, `${MARK}, swapped`, 300, [
      "Verse 2",
      "Verse 1",
    ]);
    await app.run((api) =>
      api.planItems.delete({ params: { ...params, itemId: id } })
    );
    return passed;
  },
};

const swapKeeps: Step = {
  name: "What does an item keep when its song is swapped?",
  run: async (context) => {
    const { church, scratch, place } = context;
    const [from, to] = scratch.songs;
    const { id } = await songItem(context);
    const path = `${planPath(context)}/items/${id}`;
    const change = async (attributes: WriteBody["attributes"]) => {
      const { status: code } = await church.write("PATCH", path, {
        type: "Item",
        attributes,
      });
      return {
        code,
        item: required(await church.get(path), "changed item"),
      };
    };
    const key = await church.write(
      "POST",
      `songs/${from.id}/arrangements/${from.arrangementId}/keys`,
      { type: "Key", attributes: { name: "Check", starting_key: "D" } }
    );
    const person = await assign(context, "morgan", "Keys");
    const leader = await church.write("POST", `${path}/item_assignments`, {
      type: "ItemAssignment",
      attributes: {
        assignable_type: "Person",
        assignable_id: sandboxPeople.morgan,
      },
    });
    const [category] = await church.list(
      `service_types/${place.serviceTypeId}/item_note_categories`
    );
    const note = await church.write("POST", `${path}/item_notes`, {
      type: "ItemNote",
      attributes: {
        content: "Quiet start",
        item_note_category_id: category?.id ?? null,
      },
    });
    const keyOf = (item: Parameters<typeof facts>[0]): string => {
      const keyId = relatedId(item, "key");
      if (keyId === undefined) {
        return "none";
      }
      return keyId === key.data?.id ? "the first song’s" : "another";
    };
    const facts = async (item: Awaited<ReturnType<typeof change>>["item"]) => {
      const notes = await church.list(`${path}/item_notes`);
      const read = await church.peek(`${path}?include=item_assignments`);
      return [
        `key ${keyOf(item)}`,
        `own sequence ${JSON.stringify(item.attributes.custom_arrangement_sequence ?? null)}`,
        `leaders ${read.rows.filter(({ type }) => type === "ItemAssignment").length}`,
        `notes ${notes.length}`,
      ].join(", ");
    };
    const start = await change({
      key_id: key.data?.id ?? null,
      custom_arrangement_sequence: ["Verse 1", "Verse 2"],
    });
    const before = await facts(start.item);
    const swapped = await change({
      song_id: to.id,
      arrangement_id: to.arrangementId,
    });
    const after = await facts(swapped.item);
    const cleared = await change({ custom_arrangement_sequence: [] });
    const sequence = JSON.stringify(
      cleared.item.attributes.custom_arrangement_sequence ?? null
    );
    if (note.data !== null) {
      await church.write("DELETE", `${path}/item_notes/${note.data.id}`);
    }
    if (leader.data !== null) {
      await church.write(
        "DELETE",
        `${path}/item_assignments/${leader.data.id}`
      );
    }
    await unassign(context, "morgan", person);
    await change({ song_id: from.id, arrangement_id: from.arrangementId });
    return answered(
      `Before: ${before}. After sending only the song and arrangement (${swapped.code}): ${after}. Sending an empty sequence (${cleared.code}) leaves ${sequence}. Setting up answered ${[key, leader, note].map(({ status: code }) => code).join(", ")}.`
    );
  },
};

const songLeader: Step = {
  name: "Choose a song’s leader and take them off",
  run: async (context) => {
    const { id: itemId } = await songItem(context);
    const person = await assign(context, "morgan", "Keys");
    const leader = { kind: "person", id: sandboxPeople.morgan } as const;
    const set = async (leads: boolean) => {
      await context.app.run((api) =>
        api.planItems.setLeader({
          params: { ...planParams(context), itemId },
          payload: { leader, leads },
        })
      );
      const items = await context.app.run((api) =>
        api.planItems.list({ params: planParams(context) })
      );
      return items.find(({ id }) => id === itemId)?.leaders ?? [];
    };
    const chosen = await set(true);
    const after = await set(false);
    await unassign(context, "morgan", person);
    expectSame(chosen, [leader], "Leaders once chosen");
    expectSame(after, [], "Leaders once taken off");
    return passed;
  },
};

const positionLeads: Step = {
  name: "Can a position lead a song, with nobody named?",
  run: async (context) => {
    const { church } = context;
    const { id } = await songItem(context);
    const path = `${planPath(context)}/items/${id}/item_assignments`;
    const { status: code, data } = await church.write("POST", path, {
      type: "ItemAssignment",
      attributes: {
        assignable_type: "TeamPosition",
        assignable_id: sandboxPositions.keys,
      },
    });
    if (data === null) {
      return answered(`No. Planning Center answered ${code}.`);
    }
    const removed = await church.write("DELETE", `${path}/${data.id}`);
    return answered(
      `Yes (${code}). Taking it off again answered ${removed.status}.`
    );
  },
};

const blockSomeoneElse: Step = {
  name: "Block someone else’s day, which declines that day’s request, and unblock it",
  run: async (context) => {
    const { app, church, place } = context;
    const personId = sandboxPeople.morgan;
    const request = await assign(context, "morgan", "Keys");
    await releaseRequest(context, "morgan", request);
    const blockout = await app.run((api) =>
      api.people.addBlockout({
        params: { personId },
        payload: {
          startDay: place.day,
          endDay: place.day,
          reason: `${MARK}, away`,
        },
      })
    );
    const path = `people/${personId}/blockouts`;
    const saved = required(
      await church.get(`${path}/${blockout.id}`),
      "blockout"
    );
    expectSame(
      [instant(text(saved, "starts_at")), text(saved, "reason")],
      [instant(minutes(place.day, "00:00")), `${MARK}, away`],
      "Blocked day"
    );
    const declined = await member(context, request);
    await app.run((api) =>
      api.people.removeBlockout({
        params: { personId, blockoutId: blockout.id },
      })
    );
    const left = await church.list(path);
    expectSame(
      left.some(({ id }) => id === blockout.id),
      false,
      "Blockout still there"
    );
    await unassign(context, "morgan", request);
    expectSame(declined?.attributes.status, "D", "That day’s request");
    return passed;
  },
};

const personPositions: Step = {
  name: "Give someone a position, choose their weeks, and take it back",
  run: async ({ app, church, place }) => {
    const personId = sandboxPeople.riley;
    const positionId = sandboxPositions.vocals;
    const held = async () => {
      const list = await app.run((api) =>
        api.people.positions({ params: { personId } })
      );
      return list.find((position) => position.positionId === positionId);
    };
    // Left as it was found if they already have it.
    expectSame(
      (await held()) === undefined,
      true,
      "Riley starts without Vocals"
    );
    const { serviceTypeId } = place;
    const { id: assignmentId } = await app.run((api) =>
      api.people.addPosition({
        params: { personId },
        payload: { serviceTypeId, positionId },
      })
    );
    const path = `people/${personId}/person_team_position_assignments`;
    const saved = await (async () => {
      try {
        await app.run((api) =>
          api.people.updatePosition({
            params: { personId, assignmentId },
            payload: {
              schedulePreference: "Choose Weeks",
              preferredWeeks: [1, 3],
            },
          })
        );
        const now = await church.list(path);
        return now.find(({ id }) => id === assignmentId);
      } finally {
        await app.run((api) =>
          api.people.removePosition({ params: { personId, assignmentId } })
        );
      }
    })();
    const left = await church.list(path);
    expectSame(
      [
        saved?.attributes.schedule_preference ?? null,
        saved?.attributes.preferred_weeks ?? null,
      ],
      ["Choose Weeks", ["1", "3"]],
      "How often"
    );
    expectSame(
      left.some(({ id }) => id === assignmentId),
      false,
      "Position still theirs"
    );
    return passed;
  },
};

const reminders: Step = {
  name: "Can a plan’s reminders be switched on and off?",
  run: async (context) => {
    const { church } = context;
    const path = planPath(context);
    const seen: boolean[] = [];
    // Ends switched off, so the check’s own plan never reminds anyone.
    for (const disabled of [false, true]) {
      // eslint-disable-next-line no-await-in-loop -- Each setting replaces the last.
      await church.write("PATCH", path, {
        type: "Plan",
        attributes: { reminders_disabled: disabled },
      });
      // eslint-disable-next-line no-await-in-loop -- As above.
      const plan = await church.get(path);
      seen.push(plan?.attributes.reminders_disabled === disabled);
    }
    return answered(
      seen.every(Boolean)
        ? "Yes, both ways."
        : `No. On ${seen[0] ? "took" : "was ignored"}, off ${seen[1] ? "took" : "was ignored"}.`
    );
  },
};

const lastSung: Step = {
  name: "Does a song’s last date count a plan still ahead?",
  run: async ({ church, scratch, place }) => {
    const song = required(
      await church.get(`songs/${scratch.songs[0].id}`),
      "song"
    );
    const { last_scheduled_at: last } = song.attributes;
    if (last === null || last === undefined) {
      return answered("No. A song only on a coming plan has no last date.");
    }
    return answered(
      `Yes. It reads ${JSON.stringify(last)} for a song only on the ${place.day} plan.`
    );
  },
};

const say = (what: string, read: Peek, seen: boolean): string =>
  `${what}: ${seen ? "yes" : "no"} (${read.status})`;

const VIEWER_CHART = "VERSE 1\n[D]Evening [G]falls";

/** Decides whether volunteers get the People and Songs tabs, and links from a plan to its songs. */
const viewerReads: Step = {
  name: "What can a Scheduled Viewer read?",
  run: async (context) => {
    const { church, scratch, viewer } = context;
    if (viewer === null) {
      return skipped("run with --viewer and a Scheduled Viewer’s token");
    }
    const { rows } = await viewer.peek("me");
    const me = required(rows[0], "signed-in viewer");
    expectSame(me.id, sandboxPeople[sandboxViewer], "The viewer’s person");
    const level = Schema.decodeUnknownSync(servicesPermissionLevelSchema);
    expectSame(
      [
        level(me.attributes.max_plan_permissions),
        level(me.attributes.song_permissions),
      ],
      ["Scheduled Viewer", "Scheduled Viewer"],
      "The viewer’s plan and song access"
    );

    const [planned, unplanned] = scratch.songs;
    const arrangement = `songs/${planned.id}/arrangements/${planned.arrangementId}`;
    await church.write("PATCH", arrangement, {
      type: "Arrangement",
      attributes: { chord_chart: VIEWER_CHART, chord_chart_key: "D" },
    });
    const charted = required(await church.get(arrangement), "arrangement");
    expectSame(charted.attributes.chord_chart, VIEWER_CHART, "Chart");

    const person = await assign(context, sandboxViewer, "Guitar");
    const songs = await viewer.peek("songs");
    const song = await viewer.peek(`songs/${planned.id}`);
    const chart = await viewer.peek(arrangement);
    const items = await viewer.peek(
      `${planPath(context)}/items?include=song,arrangement`
    );
    const other = await viewer.peek(`songs/${unplanned.id}`);
    const people = await viewer.peek("people");
    await unassign(context, sandboxViewer, person);

    const hasChart = (read: Peek): boolean =>
      read.rows.some((row) => row.attributes.chord_chart === VIEWER_CHART);
    return answered(
      [
        say("a song on their plan", song, song.rows.length > 0),
        say("its chart", chart, hasChart(chart)),
        say("its chart read with the plan’s items", items, hasChart(items)),
        say("a song on no plan of theirs", other, other.rows.length > 0),
        say("the Songs list", songs, songs.rows.length > 0),
        say(
          "other people in the People list",
          people,
          people.rows.some(({ id }) => id !== me.id)
        ),
      ].join("; ")
    );
  },
};

const signUp: Step = {
  name: "Can a volunteer take an open spot? (PR 541)",
  run: async (context) => {
    const { church, pause, scratch } = context;
    if (pause === null) {
      return skipped("run with --signups to turn on the signup sheet by hand");
    }
    await openSpot(context, "Keys");
    const plan = required(await church.get(planPath(context)), "plan");
    await pause(
      `Open ${text(plan, "planning_center_url")}, and on Teams turn on signup sheets for the band on this plan only. Send no email.`
    );
    const me = `people/${sandboxPeople.jake}/available_signups`;
    const found = [];
    for (const signup of await church.list(me)) {
      // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
      const sheets = await church.list(
        `${me}/${signup.id}/signup_sheets?include=signup_sheet_metadata`
      );
      found.push(
        ...sheets
          .filter((sheet) => relatedId(sheet, "plan") === scratch.planId)
          .map((sheet) => ({ signup, sheet }))
      );
    }
    const [spot] = found;
    if (spot === undefined) {
      await closeSpots(context, "Keys");
      return answered("Not listed. No signup sheet for this plan came back.");
    }
    const { signup, sheet } = spot;
    const facts = [
      `organization ${relatedId(signup, "organization") ?? "missing"}`,
      `times ${sheet.relationships?.signup_sheet_metadata === undefined ? "missing" : "listed"}`,
      `sort_date ${text(sheet, "sort_date")}`,
    ].join(", ");
    const { status: code } = await church.write(
      "POST",
      `${me}/${signup.id}/signup_sheets/${sheet.id}/accept`,
      { type: "SignupSheet", attributes: {} }
    );
    const people = await church.list(`${planPath(context)}/team_members`);
    const added = people.find(
      (person) => relatedId(person, "person") === sandboxPeople.jake
    );
    if (added !== undefined) {
      await unassign(context, "jake", added.id);
    }
    await closeSpots(context, "Keys");
    return answered(
      `${added === undefined ? "No" : `Yes, as ${text(added, "status")}`} (${code}; ${facts}).`
    );
  },
};

/** In order: later steps use the items the run sheet step leaves on the scratch plan. */
export const steps: readonly Step[] = [
  renamePlan,
  planTimes,
  timeAssignments,
  charts,
  songCredits,
  songFiles,
  linkAddresses,
  runSheet,
  teamNote,
  status,
  personTimes,
  adjustSpots,
  openUsualSpots,
  answerRequests,
  blockDays,
  copyPlan,
  undoNewPlan,
  templatePlan,
  requestDelay,
  spotTime,
  spotsAfterRemoval,
  movePosition,
  replacePerson,
  changeDate,
  tradeDates,
  shareSeries,
  repeatTime,
  swapPeople,
  swapSong,
  songDetails,
  swapKeeps,
  songLeader,
  positionLeads,
  blockSomeoneElse,
  personPositions,
  reminders,
  lastSung,
  viewerReads,
  signUp,
];

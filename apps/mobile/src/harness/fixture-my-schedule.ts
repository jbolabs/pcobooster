/** The fixture person's own schedule: answers and blocked days survive refetches. */
import {
  myBlockoutInputSchema,
  myBlockoutSchema,
  myBlockoutsPageSchema,
  myScheduleAnswerInputSchema,
} from "@pcobooster/contracts/http/my-schedule";
import type { MyBlockout } from "@pcobooster/contracts/http/my-schedule";
import { mySchedulePageSchema } from "@pcobooster/contracts/http/people-schemas";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import { zonedWallTimeToUtcIso } from "@pcobooster/planning-center-models/calendar";
import { Schema } from "effect";
import type { Json } from "effect/Schema";

import {
  withAnswer,
  withoutBlockedRequests,
} from "../features/my-schedule/data";
import { FALLBACK_TIME_ZONE } from "../lib/environment";

const scheduleCodec = Schema.toCodecJson(mySchedulePageSchema);
const blockoutsCodec = Schema.toCodecJson(myBlockoutsPageSchema);
const decodeAnswer = Schema.decodeUnknownSync(
  Schema.toCodecJson(myScheduleAnswerInputSchema)
);
const decodeBlockout = Schema.decodeUnknownSync(
  Schema.toCodecJson(myBlockoutInputSchema)
);
const decodeRemoval = Schema.decodeUnknownSync(
  Schema.Struct({ blockoutId: Schema.String })
);

/** Applies each write to later reads, as Planning Center would. */
export const makeFixtureMySchedule = () => {
  const edits: ((page: MySchedulePage) => MySchedulePage)[] = [];
  const removed = new Set<string>();
  const added: MyBlockout[] = [];
  return (tag: string, payload: Json, value: Json): Json => {
    switch (tag) {
      case "people.mySchedule": {
        let page = Schema.decodeUnknownSync(scheduleCodec)(value);
        for (const edit of edits) {
          page = edit(page);
        }
        return Schema.encodeSync(scheduleCodec)(page);
      }
      case "mySchedule.blockouts": {
        const page = Schema.decodeUnknownSync(blockoutsCodec)(value);
        return Schema.encodeSync(blockoutsCodec)({
          ...page,
          blockouts: [...page.blockouts, ...added].filter(
            ({ id }) => !removed.has(id)
          ),
        });
      }
      case "mySchedule.answer": {
        const { scheduleId, answer } = decodeAnswer(payload);
        edits.push((page) => withAnswer(page, scheduleId, answer));
        return value;
      }
      case "mySchedule.addBlockout": {
        const { startDay, endDay, reason } = decodeBlockout(payload);
        const blockout: MyBlockout = {
          id: `fixture-blockout-${added.length + 1}`,
          startDay,
          endDay,
          startsAt: new Date(
            zonedWallTimeToUtcIso(startDay, "00:00", FALLBACK_TIME_ZONE)
          ),
          endsAt: new Date(
            zonedWallTimeToUtcIso(endDay, "23:59", FALLBACK_TIME_ZONE)
          ),
          timeZone: FALLBACK_TIME_ZONE,
          allDay: true,
          reason: reason ?? "",
          repeats: false,
        };
        added.push(blockout);
        edits.push((page) =>
          withoutBlockedRequests(page, blockout, FALLBACK_TIME_ZONE)
        );
        return Schema.encodeSync(Schema.toCodecJson(myBlockoutSchema))(
          blockout
        );
      }
      case "mySchedule.removeBlockout": {
        removed.add(decodeRemoval(payload).blockoutId);
        return value;
      }
      default: {
        return value;
      }
    }
  };
};

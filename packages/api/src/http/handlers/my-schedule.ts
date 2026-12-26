import {
  addMyBlockout,
  answerMySchedule,
  getMyBlockoutDates,
  getMyBlockouts,
  getMyOpenSpots,
  getMySignups,
  removeMyBlockout,
  signUpForSpot,
} from "@pcobooster/api/application/my-schedule";
import { auditSchedule } from "@pcobooster/api/http/schedule-audit";
import type { ScheduleAuditDependencies } from "@pcobooster/api/http/schedule-audit";
import { ProductApi } from "@pcobooster/contracts/http/api";
import { HttpApiBuilder } from "effect/http-api";

/** Answers are audited like every other schedule write. */
export const myScheduleHandlers = (audit: ScheduleAuditDependencies = {}) =>
  HttpApiBuilder.group(ProductApi, "mySchedule", (handlers) =>
    handlers
      .handle("answer", ({ params, payload }) =>
        auditSchedule(
          "answer",
          {
            serviceTypeId: payload.serviceTypeId,
            planId: payload.planId,
            status: payload.answer === "accept" ? "C" : "D",
          },
          answerMySchedule({ ...params, ...payload }),
          audit
        )
      )
      .handle("blockouts", ({ query }) => getMyBlockouts(query.offset ?? 0))
      .handle("blockoutDates", ({ params, query }) =>
        getMyBlockoutDates(params.blockoutId, query.offset ?? 0)
      )
      .handle("addBlockout", ({ payload }) => addMyBlockout(payload))
      .handle("removeBlockout", ({ params }) =>
        removeMyBlockout(params.blockoutId)
      )
      .handle("signups", ({ query }) => getMySignups(query.offset ?? 0))
      .handle("openSpots", ({ params, query }) =>
        getMyOpenSpots(params.signupId, query.offset ?? 0)
      )
      .handle("signUp", ({ params, payload }) =>
        auditSchedule(
          "signUp",
          {
            serviceTypeId: payload.serviceTypeId,
            planId: payload.planId,
            status: "C",
          },
          signUpForSpot({ ...params, ...payload }),
          audit
        )
      )
  );

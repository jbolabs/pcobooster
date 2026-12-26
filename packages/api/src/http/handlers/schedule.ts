import {
  commitScheduledPerson,
  commitTrade,
  moveScheduledPerson,
  prepareScheduledPerson,
  prepareTrade,
  removeScheduledPerson,
  updateScheduledPersonStatus,
} from "@pcobooster/api/application/schedule";
import { auditSchedule } from "@pcobooster/api/http/schedule-audit";
import type { ScheduleAuditDependencies } from "@pcobooster/api/http/schedule-audit";
import { preparedWrite } from "@pcobooster/api/http/write";
import { ProductApi } from "@pcobooster/contracts/http/api";
import { HttpApiBuilder } from "effect/http-api";

/** Every schedule write is audited in D1 with its real outcome, method, and path. */
export const scheduleHandlers = (audit: ScheduleAuditDependencies = {}) =>
  HttpApiBuilder.group(ProductApi, "schedule", (handlers) =>
    handlers
      .handle("assign", ({ params, payload }) => {
        const input = { ...params, ...payload };
        return auditSchedule(
          "assign",
          input,
          preparedWrite(prepareScheduledPerson(input), (prepared) =>
            commitScheduledPerson(input, prepared)
          ),
          audit
        );
      })
      .handle("trade", ({ params, payload }) => {
        const input = { ...params, ...payload };
        const { first, second, ...position } = input;
        return auditSchedule(
          "trade",
          { ...position, ...first, tradedFor: second },
          preparedWrite(prepareTrade(input), (prepared) =>
            commitTrade(input, prepared)
          ),
          audit
        );
      })
      .handle("remove", ({ params, query }) => {
        const input = { ...params, ...query };
        return auditSchedule(
          "remove",
          input,
          removeScheduledPerson(input),
          audit
        );
      })
      .handle("updateStatus", ({ params, payload }) => {
        const input = { ...params, ...payload };
        return auditSchedule(
          "updateStatus",
          input,
          updateScheduledPersonStatus(input),
          audit
        );
      })
      .handle("move", ({ params, payload }) => {
        const input = { ...params, ...payload };
        return auditSchedule("move", input, moveScheduledPerson(input), audit);
      })
  );

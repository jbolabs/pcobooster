/** Sets up a plan and two songs, runs the list on them, and deletes everything it made. */
import { createServerDependencies } from "@pcobooster/api/server";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testServerConfig } from "@pcobooster/api/testing/server";
import type { ProductClient } from "@pcobooster/client/product-client";
import { addCalendarDaysToDayKey } from "@pcobooster/planning-center-models/calendar";

import { serveHttpForTest } from "../../../apps/server/src/test-http";
import { createLocalD1 } from "../../database/local-d1";
import { sandboxPeople } from "../roster";
import {
  CheckFailureError,
  expectSame,
  makeChurchApi,
  MARK,
  planPath,
  required,
  text,
} from "./church";
import type {
  CheckContext,
  ChurchApi,
  Credentials,
  Place,
  Scratch,
} from "./church";
import { makeGuard } from "./guard";
import type { Guard, OwnedKind, Resource } from "./guard";
import { steps } from "./steps";
import type { StepResult } from "./steps";

const SERVICE_TYPE = "Agent Sandbox • Sunday";
const BAND = "Sandbox Band";
/** Far enough past the last plan that nothing real shares the day. */
const DAYS_PAST_LAST_PLAN = 31;
const DAYS_TRIED = 60;

export interface Outcome {
  readonly name: string;
  readonly result:
    | StepResult
    | { readonly kind: "failed"; readonly why: string };
}

export interface RunOptions {
  readonly credentials: Credentials;
  /** A Scheduled Viewer’s, or null to skip what only they can answer. */
  readonly viewerCredentials: Credentials | null;
  readonly transport: typeof fetch;
  readonly spacingMs: number;
  readonly pause: CheckContext["pause"];
  readonly report: (outcome: Outcome) => void;
}

/** The failure and what caused it: a product fault's own message is written for users. */
const describe = (error: Error): string => {
  const message = error.message || error.name;
  return error.cause instanceof Error
    ? `${message} (${describe(error.cause)})`
    : message;
};

const findNamed = async (
  church: ChurchApi,
  path: string,
  name: string
): Promise<Resource> => {
  const rows = await church.list(path);
  return required(
    rows.find((row) => text(row, "name") === name),
    `“${name}”. Run bun run sandbox:apply first`
  );
};

/** A weekday nobody is scheduled or away, in this church or the signed-in person’s others. */
const findFreeDay = async (
  church: ChurchApi,
  serviceTypeId: string
): Promise<string> => {
  const me = `people/${sandboxPeople.jake}`;
  const plans = await church.list(`service_types/${serviceTypeId}/plans`);
  const requests = await church.list(`${me}/schedules`);
  const away = await church.list(`${me}/blockouts`);
  const lastPlan = [
    new Date().toISOString(),
    ...plans.map((plan) => text(plan, "sort_date")),
  ]
    .map((date) => date.slice(0, 10))
    .toSorted()
    .at(-1);
  const first = addCalendarDaysToDayKey(
    required(lastPlan, "plan dates"),
    DAYS_PAST_LAST_PLAN
  );
  const taken = new Set(
    requests.map((request) => text(request, "sort_date").slice(0, 10))
  );
  const isFree = (day: string): boolean =>
    [-1, 0, 1].every(
      (offset) => !taken.has(addCalendarDaysToDayKey(day, offset))
    ) &&
    away.every(
      (blockout) =>
        text(blockout, "ends_at").slice(0, 10) < day ||
        text(blockout, "starts_at").slice(0, 10) >
          addCalendarDaysToDayKey(day, 1)
    );
  for (let offset = 0; offset < DAYS_TRIED; offset += 1) {
    const day = addCalendarDaysToDayKey(first, offset);
    if (isFree(day)) {
      return day;
    }
  }
  throw new CheckFailureError("No free day to test on");
};

/**
 * What must read the same after the run as before it. A plan's date is left out: Planning Center
 * dates a plan without times "now".
 */
const describeChurch = async (church: ChurchApi): Promise<string[]> => {
  const lines: string[] = [];
  const add = async (path: string, names: readonly string[]) => {
    for (const row of await church.list(path)) {
      const facts = names.map((name) => JSON.stringify(row.attributes[name]));
      lines.push(`${path} ${row.id} ${facts.join(" ")}`);
    }
  };
  for (const { id } of await church.list("service_types")) {
    // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
    await add(`service_types/${id}/plans`, [
      "title",
      "service_time_count",
      "items_count",
      "plan_people_count",
      "needed_positions_count",
      "reminders_disabled",
    ]);
  }
  await add("songs", ["title", "last_scheduled_at"]);
  for (const id of Object.values(sandboxPeople)) {
    // eslint-disable-next-line no-await-in-loop -- As above.
    await add(`people/${id}/blockouts`, ["reason", "starts_at", "ends_at"]);
  }
  return lines.toSorted();
};

const adoptLeftovers = async (church: ChurchApi, guard: Guard) => {
  const adopt = async (kind: OwnedKind, path: string, name: string) => {
    for (const row of await church.list(path)) {
      if (text(row, name).startsWith(MARK)) {
        guard.adopt(kind, row.id);
      }
    }
  };
  const serviceType = await findNamed(church, "service_types", SERVICE_TYPE);
  await adopt("plan", `service_types/${serviceType.id}/plans`, "title");
  await adopt("song", "songs", "title");
  for (const id of Object.values(sandboxPeople)) {
    // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
    await adopt("blockout", `people/${id}/blockouts`, "reason");
  }
  return serviceType.id;
};

const deleteAll = async (
  church: ChurchApi,
  paths: readonly string[]
): Promise<void> => {
  const kept: string[] = [];
  for (const path of paths) {
    // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
    if ((await church.get(path)) !== null) {
      // eslint-disable-next-line no-await-in-loop -- As above.
      await church.write("DELETE", path);
      // eslint-disable-next-line no-await-in-loop -- As above.
      if ((await church.get(path)) !== null) {
        kept.push(path);
      }
    }
  }
  if (kept.length > 0) {
    throw new CheckFailureError(`Delete these by hand: ${kept.join(", ")}`);
  }
};

const ownedBlockouts = (guard: Guard): string[] =>
  Object.values(sandboxPeople).flatMap((person) =>
    guard.owned("blockout").map((id) => `people/${person}/blockouts/${id}`)
  );

/** Plans go before songs, so no plan is left holding a deleted song. */
const cleanUp = async (
  church: ChurchApi,
  guard: Guard,
  serviceTypeId: string
): Promise<void> => {
  await deleteAll(church, [
    ...ownedBlockouts(guard),
    ...guard
      .owned("plan")
      .map((id) => `service_types/${serviceTypeId}/plans/${id}`),
    ...guard.owned("song").map((id) => `songs/${id}`),
  ]);
};

/** After a failed step, takes everyone off the plan so the next step starts clean. */
const tidy = async (context: CheckContext): Promise<void> => {
  const { church, guard } = context;
  const people = await church.list(`${planPath(context)}/team_members`);
  const spots = await church.list(`${planPath(context)}/needed_positions`);
  await deleteAll(church, [
    ...ownedBlockouts(guard),
    ...people.map(({ id }) => `${planPath(context)}/team_members/${id}`),
    ...spots.map(({ id }) => `${planPath(context)}/needed_positions/${id}`),
  ]);
};

const setUp = async (
  app: ProductClient,
  church: ChurchApi,
  place: Place
): Promise<Scratch> => {
  const { id: planId } = await app.run((api) =>
    api.catalog.createPlan({
      params: { serviceTypeId: place.serviceTypeId },
      payload: { date: place.day },
    })
  );
  const path = `service_types/${place.serviceTypeId}/plans/${planId}`;
  await church.write("PATCH", path, {
    type: "Plan",
    attributes: { title: MARK, reminders_disabled: true },
  });
  const plan = required(await church.get(path), "new plan");
  expectSame(text(plan, "sort_date").slice(0, 10), place.day, "New plan’s day");
  const addSong = async (letter: string) => {
    const title = `${MARK}, song ${letter}`;
    const { song, arrangements } = await app.run((api) =>
      api.chordCharts.createSong({
        payload: { title, author: "Fictional test data" },
      })
    );
    const saved = required(await church.get(`songs/${song.id}`), "new song");
    expectSame(saved.attributes.title, title, "New song’s title");
    return {
      id: song.id,
      arrangementId: required(arrangements[0], "arrangement").id,
    };
  };
  return { planId, songs: [await addSong("A"), await addSong("B")] };
};

export interface WriteCheck {
  readonly outcomes: readonly Outcome[];
  /** Every product procedure the steps called. */
  readonly called: ReadonlySet<string>;
}

export const runWriteCheck = async ({
  credentials,
  viewerCredentials,
  transport,
  spacingMs,
  pause,
  report,
}: RunOptions): Promise<WriteCheck> => {
  const outcomes: Outcome[] = [];
  const called = new Set<string>();
  const serviceTypeIds: string[] = [];
  const guard = makeGuard({
    serviceTypeIds: () => serviceTypeIds,
    personIds: Object.values(sandboxPeople),
    transport,
    spacingMs,
  });
  const attempt = async (
    name: string,
    run: () => Promise<StepResult>
  ): Promise<boolean> => {
    let result: Outcome["result"];
    guard.takeRefusals();
    try {
      result = await run();
    } catch (error) {
      result = {
        kind: "failed",
        why: [
          describe(error instanceof Error ? error : new Error(String(error))),
          ...guard.takeRefusals(),
        ].join("\n        "),
      };
    }
    const outcome = { name, result };
    outcomes.push(outcome);
    report(outcome);
    return result.kind !== "failed";
  };

  const church = makeChurchApi(guard, credentials);
  const { runtime, binding } = await createLocalD1("write-check");
  // pcobooster signs in through the global fetch, so that goes through the guard as well.
  const ownFetch = globalThis.fetch;
  globalThis.fetch = guard.fetch;
  try {
    const serviceTypeId = await adoptLeftovers(church, guard);
    serviceTypeIds.push(serviceTypeId);
    await cleanUp(church, guard, serviceTypeId);
    const before = await describeChurch(church);
    const band = await findNamed(
      church,
      `service_types/${serviceTypeId}/teams`,
      BAND
    );
    const day = await findFreeDay(church, serviceTypeId);
    const place: Place = {
      serviceTypeId,
      bandId: band.id,
      day,
      copyDay: addCalendarDaysToDayKey(day, 1),
      templateDay: addCalendarDaysToDayKey(day, 2),
    };
    const server = createServerDependencies(
      testServerConfig({
        NODE_ENV: "development",
        APP_ENV: "local",
        DEV_AUTH_BYPASS: "1",
        DEV_PLANNING_CENTER_ACCESS: "write",
        PLANNING_CENTER_CLIENT: credentials.applicationId,
        PLANNING_CENTER_PAT: credentials.secret,
      }),
      binding,
      { kind: "registry", tier: "local" },
      {
        get: async () => await Promise.resolve(null),
        put: async () => {
          await Promise.resolve();
        },
      }
    );
    const client = serveHttpForTest({
      server,
      httpClient: httpClientFor(guard.fetch),
    }).client();
    const app: ProductClient = {
      api: client.api,
      run: async (call, options) =>
        await client.run(call, {
          ...options,
          onProcedure: (procedure) => {
            called.add(procedure);
          },
        }),
    };
    try {
      let scratch: Scratch | undefined;
      const ready = await attempt("Make a plan and two songs", async () => {
        scratch = await setUp(app, church, place);
        return { kind: "passed" };
      });
      if (ready && scratch !== undefined) {
        const context: CheckContext = {
          app,
          church,
          guard,
          place,
          scratch,
          viewer:
            viewerCredentials === null
              ? null
              : makeChurchApi(guard, viewerCredentials),
          pause,
        };
        for (const step of steps) {
          // eslint-disable-next-line no-await-in-loop -- Steps share one plan.
          const fine = await attempt(
            step.name,
            async () => await step.run(context)
          );
          if (!fine) {
            // eslint-disable-next-line no-await-in-loop -- As above.
            await tidy(context);
          }
        }
      }
    } finally {
      await attempt("Leave the church as it was", async () => {
        await cleanUp(church, guard, serviceTypeId);
        const after = await describeChurch(church);
        const changed = [
          ...before.filter((line) => !after.includes(line)),
          ...after.filter((line) => !before.includes(line)),
        ];
        expectSame(changed, [], "Changed records");
        return { kind: "passed" };
      });
    }
  } finally {
    globalThis.fetch = ownFetch;
    await runtime.dispose();
  }
  return { outcomes, called };
};

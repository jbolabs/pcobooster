/** What a step sees: the product API, and Planning Center itself to check what really happened. */
import { setTimeout as delay } from "node:timers/promises";

import type { ProductClient } from "@pcobooster/client/product-client";
import { isString } from "@pcobooster/planning-center-models/json";
import { Schema } from "effect";

import type { Attributes } from "../api";
import { sandboxPeople, sandboxPositions } from "../roster";
import {
  documentSchema,
  PLANNING_CENTER_ORIGIN,
  relatedId,
  SERVICES,
} from "./guard";
import type { Guard, Resource } from "./guard";

/** Starts every title and reason the check writes, so leftovers can be recognized. */
export const MARK = "pcobooster write check";
const MAX_PAGES = 20;
const MAX_TRIES = 3;
const TOO_MANY_REQUESTS = 429;
const NOT_FOUND = 404;

export class CheckFailureError extends Error {
  override name = "CheckFailureError";
}

export interface Credentials {
  readonly applicationId: string;
  readonly secret: string;
}

export interface WriteBody {
  readonly type: string;
  readonly attributes?: Attributes;
  readonly relationships?: Attributes;
}

/** What a read answered, refused or not. */
export interface Peek {
  readonly status: number;
  /** The first page’s records, then anything included with them. */
  readonly rows: readonly Resource[];
}

/** Planning Center's own API, past every cache pcobooster keeps. */
export interface ChurchApi {
  readonly get: (path: string) => Promise<Resource | null>;
  readonly list: (path: string) => Promise<Resource[]>;
  readonly peek: (path: string) => Promise<Peek>;
  readonly write: (
    method: "POST" | "PATCH" | "DELETE",
    path: string,
    body?: WriteBody
  ) => Promise<{ readonly status: number; readonly data: Resource | null }>;
}

export const makeChurchApi = (
  guard: Guard,
  { applicationId, secret }: Credentials
): ChurchApi => {
  const authorization = `Basic ${Buffer.from(`${applicationId}:${secret}`).toString("base64")}`;
  const send = async (
    method: string,
    path: string,
    body?: WriteBody
  ): Promise<Response> => {
    const url = path.startsWith("https:")
      ? path
      : `${PLANNING_CENTER_ORIGIN}${SERVICES}/${path}`;
    for (let attempt = 1; ; attempt += 1) {
      // eslint-disable-next-line no-await-in-loop -- Each try waits for the one before.
      const response = await guard.fetch(url, {
        method,
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
          "X-PCO-API-Version": "2018-11-01",
          "User-Agent": "pcobooster.com sandbox write check",
        },
        body: body === undefined ? undefined : JSON.stringify({ data: body }),
      });
      if (response.status !== TOO_MANY_REQUESTS || attempt === MAX_TRIES) {
        return response;
      }
      const seconds = Number(response.headers.get("Retry-After") ?? "20");
      // eslint-disable-next-line no-await-in-loop -- Waits out Planning Center's window.
      await delay(seconds * 1000);
    }
  };
  const read = async (path: string) => {
    const response = await send("GET", path);
    if (response.status === NOT_FOUND) {
      return null;
    }
    if (!response.ok) {
      throw new CheckFailureError(
        `Reading ${path} answered ${response.status}`
      );
    }
    return Schema.decodeUnknownSync(documentSchema)(await response.json());
  };
  return {
    get: async (path) => {
      const document = await read(path);
      return document === null ? null : ([document.data].flat()[0] ?? null);
    },
    list: async (path) => {
      const rows: Resource[] = [];
      let next: string | null | undefined =
        `${path}${path.includes("?") ? "&" : "?"}per_page=100`;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        // eslint-disable-next-line no-await-in-loop -- Each page names the next one.
        const document = await read(next);
        rows.push(...[document?.data ?? []].flat());
        next = document?.links?.next;
        if (next === undefined || next === null) {
          return rows;
        }
      }
      throw new CheckFailureError(`${path} has more than ${MAX_PAGES} pages`);
    },
    peek: async (path) => {
      const response = await send("GET", path);
      const document = response.ok
        ? Schema.decodeUnknownSync(documentSchema)(await response.json())
        : null;
      return {
        status: response.status,
        rows: [...[document?.data ?? []].flat(), ...(document?.included ?? [])],
      };
    },
    write: async (method, path, body) => {
      const response = await send(method, path, body);
      const decoded = Schema.decodeUnknownOption(documentSchema)(
        await response.json().catch(() => null)
      );
      return {
        status: response.status,
        data:
          response.ok && decoded._tag === "Some"
            ? ([decoded.value.data].flat()[0] ?? null)
            : null,
      };
    },
  };
};

export type PersonName = keyof typeof sandboxPeople;
export type PositionName = "Vocals" | "Guitar" | "Keys";
const positionIds: Record<PositionName, string> = {
  Vocals: sandboxPositions.vocals,
  Guitar: sandboxPositions.guitar,
  Keys: sandboxPositions.keys,
};

/** The standing sandbox records the steps build on. Found by name, never changed. */
export interface Place {
  readonly serviceTypeId: string;
  readonly bandId: string;
  /** A free weekday well past every plan, and the days after it for copies. */
  readonly day: string;
  readonly copyDay: string;
  readonly templateDay: string;
}

export interface Scratch {
  readonly planId: string;
  readonly songs: readonly {
    readonly id: string;
    readonly arrangementId: string;
  }[];
}

export interface CheckContext {
  readonly app: ProductClient;
  readonly church: ChurchApi;
  readonly guard: Guard;
  readonly place: Place;
  /** The plan and songs every step but the first two writes to. */
  readonly scratch: Scratch;
  /** Planning Center as the lowest-access volunteer sees it; it can only read. */
  readonly viewer: Pick<ChurchApi, "peek"> | null;
  /** Waits for a person to change a setting only the browser has; null when nobody is there. */
  readonly pause: ((instruction: string) => Promise<void>) | null;
}

/** An attribute that should be text; empty when it is missing or is not. */
export const text = ({ attributes }: Resource, name: string): string => {
  const value = attributes[name];
  return isString(value) ? value : "";
};

export const expectSame = (
  actual: Schema.Json | undefined,
  expected: Schema.Json,
  what: string
): void => {
  if (JSON.stringify(actual ?? null) !== JSON.stringify(expected)) {
    throw new CheckFailureError(
      `${what}: expected ${JSON.stringify(expected)}, Planning Center has ${JSON.stringify(actual ?? null)}`
    );
  }
};

export const required = <Value>(
  value: Value | null | undefined,
  what: string
): Value => {
  if (value === null || value === undefined) {
    throw new CheckFailureError(`Planning Center has no ${what}`);
  }
  return value;
};

export const planPath = ({ place, scratch }: CheckContext): string =>
  `service_types/${place.serviceTypeId}/plans/${scratch.planId}`;

export const planParams = ({ place, scratch }: CheckContext) => ({
  serviceTypeId: place.serviceTypeId,
  planId: scratch.planId,
});

/** The plan's order as people see it. */
export const titlesInOrder = async (
  { church, place }: CheckContext,
  planId: string
): Promise<string[]> => {
  const items = await church.list(
    `service_types/${place.serviceTypeId}/plans/${planId}/items`
  );
  return items
    .toSorted(
      (left, right) =>
        Number(left.attributes.sequence) - Number(right.attributes.sequence)
    )
    .map((item) => text(item, "title"));
};

const isPosition = (resource: Resource, position: PositionName): boolean => {
  const { team_position_name: name } = resource.attributes;
  return isString(name) && (name.split(" - ").at(-1) ?? "") === position;
};

export const openSpots = async (
  context: CheckContext,
  position: PositionName
): Promise<number> => {
  const needed = await context.church.list(
    `${planPath(context)}/needed_positions`
  );
  return needed
    .filter((record) => isPosition(record, position))
    .reduce((sum, { attributes }) => sum + Number(attributes.quantity), 0);
};

/** Asks for one open spot by name, as `alchemy.sandbox.ts` does. */
export const openSpot = async (
  context: CheckContext,
  position: PositionName
): Promise<number> => {
  const { status } = await context.church.write(
    "POST",
    `${planPath(context)}/needed_positions`,
    {
      type: "NeededPosition",
      attributes: { quantity: 1 },
      relationships: {
        team: { data: { type: "Team", id: context.place.bandId } },
        team_position: {
          data: { type: "TeamPosition", id: positionIds[position] },
        },
      },
    }
  );
  return status;
};

export const closeSpots = async (
  context: CheckContext,
  position: PositionName
): Promise<void> => {
  const path = `${planPath(context)}/needed_positions`;
  for (const record of await context.church.list(path)) {
    if (isPosition(record, position)) {
      // eslint-disable-next-line no-await-in-loop -- The guard sends one request at a time.
      await context.church.write("DELETE", `${path}/${record.id}`);
    }
  }
};

export const member = async (
  context: CheckContext,
  planPersonId: string
): Promise<Resource | null> =>
  await context.church.get(`${planPath(context)}/team_members/${planPersonId}`);

/** Schedules someone through pcobooster and checks they are on the plan, unanswered. */
export const assign = async (
  context: CheckContext,
  person: PersonName,
  position: PositionName
): Promise<string> => {
  const { data } = await context.app.run((api) =>
    api.schedule.assign({
      params: planParams(context),
      payload: {
        personId: sandboxPeople[person],
        teamId: context.place.bandId,
        positionId: positionIds[position],
        oneOff: false,
      },
    })
  );
  const added = required(await member(context, data.id), "added person");
  expectSame(relatedId(added, "person"), sandboxPeople[person], "Person");
  expectSame(added.attributes.status, "U", "Status after scheduling");
  expectSame(isPosition(added, position), true, `Scheduled as ${position}`);
  return data.id;
};

const LISTING_TRIES = 20;
const LISTING_WAIT_MS = 1500;

/**
 * Waits until a new request is in the person's own schedule, where pcobooster finds it, and says
 * how many seconds that took.
 */
export const awaitRequest = async (
  { church, scratch }: CheckContext,
  person: PersonName,
  planPersonId: string
): Promise<number> => {
  const path = `people/${sandboxPeople[person]}/schedules`;
  const started = Date.now();
  let otherId: string | undefined;
  for (let tries = 0; tries < LISTING_TRIES; tries += 1) {
    if (tries > 0) {
      // eslint-disable-next-line no-await-in-loop -- Gives Planning Center time to list it.
      await delay(LISTING_WAIT_MS);
    }
    // eslint-disable-next-line no-await-in-loop -- As above.
    const rows = await church.list(path);
    if (rows.some(({ id }) => id === planPersonId)) {
      return Math.round((Date.now() - started) / 1000);
    }
    otherId = rows.find((row) => relatedId(row, "plan") === scratch.planId)?.id;
  }
  throw new CheckFailureError(
    otherId === undefined
      ? "The request never reached the person’s schedule"
      : "The person’s schedule lists the request under another id"
  );
};

/**
 * Puts a new request in the person's own schedule. A team that prepares its emails keeps requests
 * out of it until someone sends them; this lets the request through without sending anything.
 */
export const releaseRequest = async (
  context: CheckContext,
  person: PersonName,
  planPersonId: string
): Promise<number> => {
  await context.church.write(
    "PATCH",
    `${planPath(context)}/team_members/${planPersonId}`,
    { type: "PlanPerson", attributes: { prepare_notification: false } }
  );
  return await awaitRequest(context, person, planPersonId);
};

export const unassign = async (
  context: CheckContext,
  person: PersonName,
  planPersonId: string
): Promise<void> => {
  await context.app.run((api) =>
    api.schedule.remove({
      params: { planPersonId },
      query: { ...planParams(context), personId: sandboxPeople[person] },
    })
  );
  const left = await member(context, planPersonId);
  expectSame(left?.id, null, "Removed person");
};

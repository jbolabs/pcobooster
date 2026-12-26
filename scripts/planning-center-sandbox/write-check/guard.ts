/**
 * The one door between the write check and Planning Center. The product API and the check's own
 * requests both send through it, so a mistake in a step cannot reach anything but the records
 * this run made: every write is refused unless the credential belongs to the sandbox
 * organization and the path names one of those records.
 */
import { setTimeout as delay } from "node:timers/promises";

import { Schema } from "effect";

import { assertSandboxOrganization, SandboxError } from "../api";

export const PLANNING_CENTER_ORIGIN = "https://api.planningcenteronline.com";
/** Holds a file for an hour until a record uses it; nothing in the church shows it before. */
export const UPLOAD_URL = "https://upload.planningcenteronline.com/v2/files";
export const SERVICES = "/services/v2";

const relationSchema = Schema.Struct({
  data: Schema.optional(
    Schema.NullOr(
      Schema.Union([
        Schema.Struct({ type: Schema.String, id: Schema.String }),
        Schema.Array(Schema.Struct({ type: Schema.String, id: Schema.String })),
      ])
    )
  ),
});
export const resourceSchema = Schema.Struct({
  id: Schema.String,
  type: Schema.String,
  attributes: Schema.Record(Schema.String, Schema.Json),
  relationships: Schema.optional(Schema.Record(Schema.String, relationSchema)),
});
export type Resource = typeof resourceSchema.Type;
export const documentSchema = Schema.Struct({
  data: Schema.Union([resourceSchema, Schema.Array(resourceSchema)]),
  included: Schema.optional(Schema.Array(resourceSchema)),
  links: Schema.optional(
    Schema.Struct({ next: Schema.optional(Schema.NullOr(Schema.String)) })
  ),
});
const decodeDocument = Schema.decodeUnknownOption(documentSchema);
const newPlanSchema = Schema.Struct({
  data: Schema.Struct({
    attributes: Schema.Struct({
      count: Schema.Literal(1),
      copy_people: Schema.Literal(false),
    }),
  }),
});
const newMemberSchema = Schema.Struct({
  data: Schema.Struct({
    attributes: Schema.Struct({ person_id: Schema.String }),
  }),
});

export const relatedId = (
  { relationships }: Resource,
  name: string
): string | undefined => {
  const data = relationships?.[name]?.data;
  return data !== null && data !== undefined && "id" in data
    ? data.id
    : undefined;
};

export const relatedIds = (
  { relationships }: Resource,
  name: string
): string[] =>
  [relationships?.[name]?.data ?? []]
    .flat()
    .map(({ id }) => id)
    .toSorted();

/** The records a run may change: the ones it made, by the kind of path that names them. */
export type OwnedKind =
  | "plan"
  | "planTime"
  | "planPerson"
  | "song"
  | "blockout"
  | "positionAssignment"
  | "signupSheet";

export interface GuardOptions {
  /** The only service types a plan may be made in, and the only people who may be scheduled. */
  readonly serviceTypeIds: () => readonly string[];
  readonly personIds: readonly string[];
  readonly transport: typeof fetch;
  /** Between requests, to stay under Planning Center's 100 in 20 seconds. */
  readonly spacingMs: number;
}

export interface Guard {
  readonly fetch: typeof fetch;
  /** Takes over a record an interrupted earlier run left behind. */
  readonly adopt: (kind: OwnedKind, id: string) => void;
  readonly owned: (kind: OwnedKind) => readonly string[];
  /** Refusals since the last call, with Planning Center's own reasons. */
  readonly takeRefusals: () => readonly string[];
}

/** Lists whose rows belong to the run because the plan in the path does. */
const LEARNED: readonly (readonly [RegExp, OwnedKind])[] = [
  [/\/plans\/(?<plan>\d+)\/plan_times$/u, "planTime"],
  [/\/plans\/(?<plan>\d+)\/team_members$/u, "planPerson"],
];

/** Writes to a record the run owns: the pattern's `id` must be one of that kind. */
const OWNED_WRITES: readonly (readonly [RegExp, OwnedKind])[] = [
  [/^service_types\/\d+\/plans\/(?<id>\d+)(?:\/.+)?$/u, "plan"],
  [/^service_types\/\d+\/plan_times\/(?<id>\d+)$/u, "planTime"],
  [/^songs\/(?<id>\d+)(?:\/.+)?$/u, "song"],
  [/^people\/\d+\/plan_people\/(?<id>\d+)$/u, "planPerson"],
  [/^people\/\d+\/schedules\/(?<id>\d+)\/(?:accept|decline)$/u, "planPerson"],
  [/^people\/\d+\/blockouts\/(?<id>\d+)$/u, "blockout"],
  [
    /^service_types\/\d+\/team_positions\/\d+\/person_team_position_assignments\/(?<id>\d+)$/u,
    "positionAssignment",
  ],
  [
    /^people\/\d+\/available_signups\/\d+\/signup_sheets\/(?<id>\d+)\/accept$/u,
    "signupSheet",
  ],
];

const errorsSchema = Schema.Struct({
  errors: Schema.Array(
    Schema.Struct({
      title: Schema.optional(Schema.String),
      detail: Schema.optional(Schema.String),
    })
  ),
});

const describeRefusal = async (
  { method }: Request,
  path: string,
  response: Response
): Promise<string> => {
  const body = Schema.decodeUnknownOption(errorsSchema)(
    await response
      .clone()
      .json()
      .catch(() => null)
  );
  const reasons =
    body._tag === "Some"
      ? body.value.errors.map(({ title, detail }) => detail ?? title ?? "")
      : [];
  return [`${method} ${path} answered ${response.status}`, ...reasons].join(
    ": "
  );
};

const CREATE_PLANS = /^service_types\/(?<id>\d+)\/create_plans$/u;
const CREATE_POSITION_ASSIGNMENT =
  /^service_types\/(?<id>\d+)\/team_positions\/\d+\/person_team_position_assignments$/u;
const CREATE_BLOCKOUT = /^people\/(?<id>\d+)\/blockouts$/u;

const refuse = (method: string, pathname: string): never => {
  throw new SandboxError(
    `Refusing ${method} ${pathname}: it is not a record this check made.`
  );
};

const servicesPath = (url: URL): string =>
  url.pathname.startsWith(`${SERVICES}/`)
    ? url.pathname.slice(SERVICES.length + 1)
    : "";

export const makeGuard = (options: GuardOptions): Guard => {
  const records = new Map<OwnedKind, Set<string>>();
  const adopt = (kind: OwnedKind, id: string): void => {
    records.set(kind, (records.get(kind) ?? new Set()).add(id));
  };
  const owns = (kind: OwnedKind, id: string | undefined): boolean =>
    id !== undefined && records.get(kind)?.has(id) === true;

  let tail: Promise<unknown> = Promise.resolve();
  /** One request at a time, so the spacing holds however many the product API starts. */
  const send = async (request: Request): Promise<Response> => {
    const previous = tail;
    const turn = Promise.withResolvers<null>();
    tail = turn.promise;
    await previous;
    try {
      return await options.transport(request);
    } finally {
      await delay(options.spacingMs);
      turn.resolve(null);
    }
  };

  const verified = new Map<string, Promise<void>>();
  const verify = async (authorization: string): Promise<void> => {
    const response = await send(
      new Request(`${PLANNING_CENTER_ORIGIN}${SERVICES}`, {
        headers: { Authorization: authorization },
        redirect: "error",
      })
    );
    if (!response.ok) {
      throw new SandboxError(
        `Planning Center identity check failed: HTTP ${response.status}`
      );
    }
    const { data } = Schema.decodeUnknownSync(
      Schema.Struct({ data: resourceSchema })
    )(await response.json());
    assertSandboxOrganization(data);
  };
  /** Per credential, not per run: a second one must prove itself too. */
  const ensureSandbox = async (authorization: string): Promise<void> => {
    const check = verified.get(authorization) ?? verify(authorization);
    verified.set(authorization, check);
    await check;
  };

  /** What a create for a sandbox person makes, when the path or the body names one. */
  const createdForPerson = (
    path: string,
    bodyNamesSandboxPerson: boolean
  ): OwnedKind | undefined => {
    const personId = CREATE_BLOCKOUT.exec(path)?.groups?.id;
    if (personId !== undefined && options.personIds.includes(personId)) {
      return "blockout";
    }
    const serviceTypeId = CREATE_POSITION_ASSIGNMENT.exec(path)?.groups?.id;
    return serviceTypeId !== undefined &&
      options.serviceTypeIds().includes(serviceTypeId) &&
      bodyNamesSandboxPerson
      ? "positionAssignment"
      : undefined;
  };

  /** What a create makes, or null for a write to a record the run already owns. */
  const authorizeWrite = async (
    request: Request,
    path: string
  ): Promise<OwnedKind | null> => {
    const { method } = request;
    const body: unknown = await request
      .clone()
      .json()
      .catch(() => null);
    const bodyNamesSandboxPerson =
      Schema.is(newMemberSchema)(body) &&
      options.personIds.includes(body.data.attributes.person_id);
    if (method === "POST") {
      if (path === "songs") {
        return "song";
      }
      const serviceTypeId = CREATE_PLANS.exec(path)?.groups?.id;
      if (
        serviceTypeId !== undefined &&
        options.serviceTypeIds().includes(serviceTypeId) &&
        Schema.is(newPlanSchema)(body)
      ) {
        return "plan";
      }
      const created = createdForPerson(path, bodyNamesSandboxPerson);
      if (created !== undefined) {
        return created;
      }
    }
    if (
      method === "POST" &&
      path.endsWith("/team_members") &&
      !bodyNamesSandboxPerson
    ) {
      return refuse(method, path);
    }
    const allowed = OWNED_WRITES.some(([pattern, kind]) =>
      owns(kind, pattern.exec(path)?.groups?.id)
    );
    return allowed ? null : refuse(method, path);
  };

  let refusals: string[] = [];

  const learn = async (
    response: Response,
    path: string,
    created: OwnedKind | null
  ): Promise<void> => {
    const listed = LEARNED.find(([pattern]) =>
      owns("plan", pattern.exec(path)?.groups?.plan)
    )?.[1];
    const kind = created ?? listed;
    const sheets = path.endsWith("/signup_sheets");
    if (!response.ok || (kind === undefined && !sheets)) {
      return;
    }
    const document = decodeDocument(
      await response
        .clone()
        .json()
        .catch(() => null)
    );
    if (document._tag === "None") {
      return;
    }
    for (const resource of [document.value.data].flat()) {
      if (kind !== undefined) {
        adopt(kind, resource.id);
      } else if (owns("plan", relatedId(resource, "plan"))) {
        adopt("signupSheet", resource.id);
      }
    }
  };

  const guarded = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    const request = new Request(input, { ...init, redirect: "error" });
    const url = new URL(request.url);
    const uploads = request.method === "POST" && request.url === UPLOAD_URL;
    if (url.origin !== PLANNING_CENTER_ORIGIN && !uploads) {
      throw new SandboxError(`Refusing a request to ${url.origin}.`);
    }
    await ensureSandbox(request.headers.get("Authorization") ?? "");
    if (uploads) {
      return await send(request);
    }
    const path = servicesPath(url);
    const created =
      request.method === "GET" ? null : await authorizeWrite(request, path);
    const response = await send(request);
    await learn(response, path, created);
    if (!response.ok) {
      refusals.push(await describeRefusal(request, path, response));
    }
    return response;
  };

  return {
    fetch: guarded,
    adopt,
    owned: (kind) => [...(records.get(kind) ?? [])],
    takeRefusals: () => {
      const taken = refusals;
      refusals = [];
      return taken;
    },
  };
};

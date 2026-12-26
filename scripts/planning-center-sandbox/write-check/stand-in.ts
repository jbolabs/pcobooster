/**
 * An in-memory stand-in for the sandbox church, to rehearse the write check without touching
 * Planning Center. Its answers to the open questions are assumptions, set by `Behavior`; only a
 * run on the sandbox says which are true.
 */
import { isString } from "@pcobooster/planning-center-models/json";
import { Schema } from "effect";

import { sandboxOrganization } from "../api";
import { sandboxPeople, sandboxPositions, sandboxViewer } from "../roster";
import { SERVICES, UPLOAD_URL } from "./guard";

type Json = Schema.Json;
interface Identifier {
  type: string;
  id: string;
}
interface Row {
  type: string;
  id: string;
  attributes: Record<string, Json>;
  relationships: Record<string, { data: Identifier | Identifier[] | null }>;
}

export interface StandIn {
  readonly fetch: typeof fetch;
  /** Every write it received, in order. */
  readonly writes: readonly string[];
  /** Offers every open spot on a signup sheet, as a leader does in the browser. */
  readonly turnOnSignups: () => void;
}

/** The credential that signs in to the stand-in as a Scheduled Viewer. */
export const standInViewer = {
  applicationId: "stand-in-viewer",
  secret: "stand-in-viewer",
};
const VIEWER_AUTHORIZATION = `Basic ${Buffer.from(`${standInViewer.applicationId}:${standInViewer.secret}`).toString("base64")}`;

export interface Behavior {
  /** A write Planning Center accepts and then ignores, by the end of its path. */
  readonly ignoredWrite?: string;
  /** The organization the credential belongs to. */
  readonly organizationId?: string;
}

const bodySchema = Schema.Struct({
  data: Schema.Struct({
    attributes: Schema.optional(Schema.Record(Schema.String, Schema.Json)),
    relationships: Schema.optional(
      Schema.Record(
        Schema.String,
        Schema.Struct({
          data: Schema.NullOr(
            Schema.Union([
              Schema.Struct({ type: Schema.String, id: Schema.String }),
              Schema.Array(
                Schema.Struct({ type: Schema.String, id: Schema.String })
              ),
            ])
          ),
        })
      )
    ),
  }),
});
type Body = (typeof bodySchema.Type)["data"];

const TYPES = new Map(
  Object.entries({
    arrangements: "Arrangement",
    attachments: "Attachment",
    available_signups: "AvailableSignup",
    blockouts: "Blockout",
    item_assignments: "ItemAssignment",
    item_note_categories: "ItemNoteCategory",
    item_notes: "ItemNote",
    items: "Item",
    keys: "Key",
    needed_positions: "NeededPosition",
    people: "Person",
    person_team_position_assignments: "PersonTeamPositionAssignment",
    plan_people: "PlanPerson",
    plan_templates: "PlanTemplate",
    plan_times: "PlanTime",
    plans: "Plan",
    schedules: "PlanPerson",
    service_types: "ServiceType",
    signup_sheets: "SignupSheet",
    songs: "Song",
    team_members: "PlanPerson",
    team_positions: "TeamPosition",
    teams: "Team",
  })
);
const parentTypes = [
  "Arrangement",
  "Item",
  "Plan",
  "Song",
  "Person",
  "ServiceType",
  "TeamPosition",
] as const;
/** `song_id` in a body is the `song` relationship in the answer. */
const LINKS = new Map(
  Object.entries({
    song_id: "Song",
    arrangement_id: "Arrangement",
    key_id: "Key",
    person_id: "Person",
    team_id: "Team",
    item_note_category_id: "ItemNoteCategory",
  })
);
const identifiers = (
  data: Identifier | readonly Identifier[] | null | undefined
): Identifier[] => [data ?? []].flat();
const relationName = (type: string): string =>
  type.replaceAll(/(?<=[a-z])(?=[A-Z])/gu, "_").toLowerCase();

const SERVICE_TYPE_ID = "1700001";
const BAND_ID = "7100001";
const FIRST_PLAN_DAY = "2027-02-21";

export const makeStandIn = (behavior: Behavior = {}): StandIn => {
  const rows = new Map<string, Row>();
  const writes: string[] = [];
  let lastId = 9_000_000;
  const add = (
    type: string,
    attributes: Row["attributes"],
    links: Record<string, Identifier | Identifier[] | null> = {},
    id = String((lastId += 1))
  ): Row => {
    const row: Row = {
      type,
      id,
      attributes,
      relationships: Object.fromEntries(
        Object.entries(links).map(([name, data]) => [name, { data }])
      ),
    };
    rows.set(`${type}:${id}`, row);
    return row;
  };
  const find = (type: string, id: string) => rows.get(`${type}:${id}`);
  const linkId = (row: Row, name: string): string | undefined => {
    const data = row.relationships[name]?.data;
    return data === null || data === undefined || Array.isArray(data)
      ? undefined
      : data.id;
  };
  const all = (type: string, link?: string, id?: string): Row[] =>
    [...rows.values()].filter(
      (row) =>
        row.type === type && (link === undefined || linkId(row, link) === id)
    );
  const ref = ({ type, id }: Row): Identifier => ({ type, id });

  const serviceType = add(
    "ServiceType",
    { name: "Agent Sandbox • Sunday", sequence: 1, archived_at: null },
    {},
    SERVICE_TYPE_ID
  );
  const band = add(
    "Team",
    { name: "Sandbox Band" },
    { service_type: ref(serviceType) },
    BAND_ID
  );
  add(
    "ItemNoteCategory",
    { name: "Sound", sequence: 1 },
    {
      service_type: ref(serviceType),
    }
  );
  for (const [name, id] of Object.entries(sandboxPeople)) {
    add("Person", { first_name: name, last_name: "Sandbox", name }, {}, id);
  }
  const holders = {
    vocals: ["avery", "morgan"],
    guitar: ["riley", "avery"],
    keys: ["morgan", "jake"],
  } as const;
  for (const [key, people] of Object.entries(holders)) {
    const position = add(
      "TeamPosition",
      { name: `${key[0]?.toUpperCase()}${key.slice(1)}` },
      { team: ref(band), service_type: ref(serviceType) },
      sandboxPositions[
        Schema.decodeUnknownSync(Schema.Literals(["vocals", "guitar", "keys"]))(
          key
        )
      ]
    );
    for (const person of people) {
      add(
        "PersonTeamPositionAssignment",
        {},
        {
          person: { type: "Person", id: sandboxPeople[person] },
          team_position: ref(position),
        }
      );
    }
  }

  const addPlan = (day: string, title: Json): Row => {
    const plan = add(
      "Plan",
      {
        title,
        series_title: null,
        sort_date: `${day}T10:00:00Z`,
        created_at: "2026-12-01T00:00:00Z",
        service_time_count: 1,
        reminders_disabled: false,
        planning_center_url:
          "https://services.planningcenteronline.com/plans/1",
      },
      { service_type: ref(serviceType), series: null }
    );
    for (const [name, kind, start, end] of [
      ["Rehearsal", "rehearsal", "16:30", "17:30"],
      ["Service", "service", "18:00", "19:15"],
    ] as const) {
      add(
        "PlanTime",
        {
          name,
          time_type: kind,
          starts_at: `${day}T${start}:00Z`,
          ends_at: `${day}T${end}:00Z`,
        },
        { plan: ref(plan) }
      );
    }
    return plan;
  };
  addPlan(FIRST_PLAN_DAY, `Sandbox Sunday ${FIRST_PLAN_DAY}`);
  const template = add(
    "PlanTemplate",
    { name: "Usual Sunday" },
    {
      service_type: ref(serviceType),
    }
  );
  add(
    "Item",
    { title: "Welcome", item_type: "item", sequence: 1 },
    {
      plan_template: ref(template),
    }
  );

  /** Moves a named spot's quantity, as scheduling and unscheduling do. */
  const changeSpots = (member: Row, change: number): void => {
    const planId = linkId(member, "plan");
    const { team_position_name: name } = member.attributes;
    const spot = all("NeededPosition", "plan", planId).find(
      (row) => row.attributes.team_position_name === name
    );
    if (spot !== undefined) {
      const quantity = Number(spot.attributes.quantity) + change;
      spot.attributes.quantity = quantity;
      if (quantity === 0) {
        rows.delete(`NeededPosition:${spot.id}`);
      }
    } else if (change > 0 && planId !== undefined) {
      add(
        "NeededPosition",
        { quantity: change, team_position_name: name ?? null },
        { plan: { type: "Plan", id: planId }, team: ref(band) }
      );
    }
  };

  const apply = (row: Row, { attributes, relationships }: Body): void => {
    for (const [name, value] of Object.entries(attributes ?? {})) {
      const type = LINKS.get(name);
      if (type === undefined) {
        row.attributes[name] = value;
      } else if (isString(value)) {
        row.relationships[relationName(type)] = { data: { type, id: value } };
      }
    }
    for (const [name, { data }] of Object.entries(relationships ?? {})) {
      row.relationships[name] = {
        data:
          data !== null && "id" in data
            ? data
            : (data?.map(({ type, id }) => ({ type, id })) ?? null),
      };
    }
    row.attributes.updated_at = "2027-01-01T00:00:00Z";
  };

  const createPlans = (body: Body): Row => {
    const [source] = identifiers(body.relationships?.plan?.data);
    const [from] = identifiers(body.relationships?.template?.data);
    const day = body.attributes?.base_date;
    const original = source === undefined ? undefined : find("Plan", source.id);
    const plan = addPlan(
      isString(day) ? day : FIRST_PLAN_DAY,
      original?.attributes.title ?? null
    );
    const items =
      from === undefined
        ? all("Item", "plan", source?.id ?? "none")
        : all("Item", "plan_template", from.id);
    for (const item of items) {
      add(
        "Item",
        { ...item.attributes },
        {
          ...Object.fromEntries(
            Object.entries(item.relationships)
              .filter(([name]) => name !== "plan_template")
              .map(([name, { data }]) => [name, data])
          ),
          plan: ref(plan),
        }
      );
    }
    return plan;
  };

  const answerRequest = (id: string, answer: string, body: Body): boolean => {
    const row = find("PlanPerson", id);
    if (row === undefined || row.attributes.prepare_notification === true) {
      return false;
    }
    row.attributes.status = answer === "accept" ? "C" : "D";
    row.attributes.decline_reason = body.attributes?.reason ?? null;
    return true;
  };

  const turnOnSignups = (): void => {
    const signup = add(
      "AvailableSignup",
      { service_type_name: "Agent Sandbox • Sunday", signups_available: true },
      {
        person: { type: "Person", id: sandboxPeople.jake },
        service_type: ref(serviceType),
        organization: { type: "Organization", id: sandboxOrganization.id },
      }
    );
    for (const spot of all("NeededPosition")) {
      const planId = linkId(spot, "plan") ?? "";
      const times = all("PlanTime", "plan", planId).map(({ attributes }) =>
        add("SignupSheetMetadata", { ...attributes, conflicts: {} })
      );
      add(
        "SignupSheet",
        {
          position_name: spot.attributes.team_position_name ?? null,
          team_name: "Sandbox Band",
          sort_date: find("Plan", planId)?.attributes.sort_date ?? null,
        },
        {
          available_signup: ref(signup),
          plan: { type: "Plan", id: planId },
          signup_sheet_metadata: times.map(ref),
        }
      );
    }
  };

  /** Adds the person as confirmed, and the sheet is gone. */
  const takeSpot = (personId: string, sheetId: string): boolean => {
    const sheet = find("SignupSheet", sheetId);
    const planId = sheet === undefined ? undefined : linkId(sheet, "plan");
    if (sheet === undefined || planId === undefined) {
      return false;
    }
    rows.delete(`SignupSheet:${sheetId}`);
    const member = add(
      "PlanPerson",
      {
        status: "C",
        team_position_name: sheet.attributes.position_name ?? null,
      },
      {
        person: { type: "Person", id: personId },
        plan: { type: "Plan", id: planId },
        team: ref(band),
        times: all("PlanTime", "plan", planId).map(ref),
      }
    );
    changeSpots(member, -1);
    return true;
  };

  /** Takes a spot on a signup sheet, or answers a request. */
  const respondToPerson = (
    path: readonly string[],
    answer: string,
    body: Body
  ): Response => {
    const id = path.at(-2) ?? "";
    const done =
      path.at(-3) === "signup_sheets"
        ? takeSpot(path[1] ?? "", id)
        : answerRequest(id, answer, body);
    return new Response(null, { status: done ? 204 : 404 });
  };

  /** Unlike notes, assignments are found through their item's own list. */
  const assign = (row: Row): void => {
    const { assignable_type: type, assignable_id: id } = row.attributes;
    const item = find("Item", linkId(row, "item") ?? "");
    if (item === undefined || !isString(type) || !isString(id)) {
      return;
    }
    row.relationships.assignable = { data: { type, id } };
    item.relationships.item_assignments = {
      data: [
        ...identifiers(item.relationships.item_assignments?.data),
        ref(row),
      ],
    };
  };

  const describeLink = ({ attributes }: Row): void => {
    const { remote_link: address } = attributes;
    if (isString(address)) {
      attributes.pco_type = address.includes("youtube.")
        ? "AttachmentYoutube"
        : "AttachmentLink";
      attributes.linked_url =
        "https://services.planningcenteronline.com/songs/1/arrangements/1";
    }
  };

  const declineBlocked = (blockout: Row): void => {
    const person = linkId(blockout, "person");
    for (const { attributes } of all("PlanPerson", "person", person)) {
      if (
        attributes.status === "U" &&
        attributes.prepare_notification !== true
      ) {
        attributes.status = "D";
      }
    }
  };

  const finishNew = (row: Row): void => {
    const planId = linkId(row, "plan");
    if (row.type === "Item") {
      row.attributes.sequence = all("Item", "plan", planId).length;
      row.attributes.item_type =
        linkId(row, "song") === undefined
          ? (row.attributes.item_type ?? "item")
          : "song";
      const song = find("Song", linkId(row, "song") ?? "");
      if (song !== undefined) {
        song.attributes.last_scheduled_at =
          find("Plan", planId ?? "")?.attributes.sort_date ?? null;
      }
    }
    if (row.type === "ItemAssignment") {
      assign(row);
    }
    if (row.type === "PlanPerson") {
      row.relationships.times = {
        data: all("PlanTime", "plan", planId).map(ref),
      };
      // Sandbox Band holds a request back until its email is sent or called off.
      row.attributes.prepare_notification = true;
      changeSpots(row, -1);
    }
    if (row.type === "NeededPosition") {
      const position = find("TeamPosition", linkId(row, "team_position") ?? "");
      row.attributes.team_position_name = position?.attributes.name ?? null;
    }
    if (row.type === "Attachment") {
      describeLink(row);
    }
    if (row.type === "Blockout") {
      declineBlocked(row);
    }
  };

  const listed = (path: readonly string[]): Row[] | null => {
    const type = TYPES.get(path.at(-1) ?? "");
    if (type === undefined) {
      return null;
    }
    const parent = path.length > 1 ? TYPES.get(path.at(-3) ?? "") : undefined;
    const found =
      parent === undefined
        ? all(type)
        : all(type, relationName(parent), path.at(-2));
    return path.at(-1) === "schedules"
      ? found.filter((row) => row.attributes.prepare_notification !== true)
      : found;
  };

  /** `team_position.team` is the team of each position, as one step after the other. */
  const related = (found: readonly Row[], include: string): Row[] => {
    if (include === "item_notes") {
      return found.flatMap((row) => all("ItemNote", "item", row.id));
    }
    let step = [...found];
    for (const name of include.split(".")) {
      step = step.flatMap((row) =>
        [row.relationships[name]?.data ?? []]
          .flat()
          .flatMap(({ type, id }) => find(type, id) ?? [])
      );
    }
    return step;
  };

  const included = (found: readonly Row[], url: URL): Row[] =>
    (url.searchParams.get("include") ?? "")
      .split(",")
      .flatMap((name) => related(found, name));

  const answer = (data: Row | Row[], url: URL): Response =>
    Response.json({ data, included: included([data].flat(), url) });

  const read = (path: readonly string[], url: URL): Response => {
    if (path[0] === "me") {
      const me = find("Person", sandboxPeople.jake);
      return me === undefined
        ? new Response(null, { status: 404 })
        : answer(me, url);
    }
    if (path.length === 0) {
      return Response.json({
        data: {
          type: "Organization",
          id: behavior.organizationId ?? sandboxOrganization.id,
          attributes: {
            name: sandboxOrganization.name,
            time_zone: sandboxOrganization.timeZone,
            people_allowed: 5,
          },
        },
      });
    }
    const found =
      path.length % 2 === 0
        ? find(TYPES.get(path.at(-2) ?? "") ?? "", path.at(-1) ?? "")
        : listed(path);
    return found === undefined || found === null
      ? Response.json({ errors: [{ title: "Not found" }] }, { status: 404 })
      : answer(found, url);
  };

  const openAttachment = (id: string, url: URL): Response => {
    const address = find("Attachment", id)?.attributes.remote_link ?? null;
    return answer(
      {
        type: "AttachmentActivity",
        id,
        attributes: { attachment_url: address },
        relationships: {},
      },
      url
    );
  };

  const create = (path: readonly string[], body: Body, url: URL): Response => {
    const action = path.at(-1) ?? "";
    if (action === "create_plans") {
      return Response.json({ data: [createPlans(body)] });
    }
    if (action === "item_reorder") {
      const { sequence } = body.attributes ?? {};
      for (const [index, id] of (Array.isArray(sequence)
        ? sequence
        : []
      ).entries()) {
        const item = find("Item", String(id));
        if (item !== undefined) {
          item.attributes.sequence = index + 1;
        }
      }
      return new Response(null, { status: 204 });
    }
    if (action === "accept" || action === "decline") {
      return respondToPerson(path, action, body);
    }
    if (action === "open") {
      return openAttachment(path.at(-2) ?? "", url);
    }
    const type = TYPES.get(action);
    if (type === undefined) {
      return new Response(null, { status: 404 });
    }
    const row = add(type, {});
    for (const [index, name] of path.entries()) {
      const parent = TYPES.get(name);
      const id = path[index + 1];
      if (
        id !== undefined &&
        parentTypes.some((candidate) => candidate === parent)
      ) {
        row.relationships[relationName(parent ?? "")] = {
          data: { type: parent ?? "", id },
        };
      }
    }
    apply(row, body);
    finishNew(row);
    return answer(row, url);
  };

  const remove = (row: Row): void => {
    rows.delete(`${row.type}:${row.id}`);
    if (row.type === "PlanPerson") {
      changeSpots(row, 1);
    }
    for (const child of all("Item", relationName(row.type), row.id)) {
      rows.delete(`Item:${child.id}`);
    }
  };

  /**
   * What Planning Center’s help says of a Scheduled Viewer: no Songs or People page, but the
   * songs on plans they serve on. That the API follows the help is an assumption.
   */
  const viewerMayRead = ([kind, id]: readonly string[]): boolean => {
    if (kind === "people") {
      return id === sandboxPeople[sandboxViewer];
    }
    const plans = new Set(
      all("PlanPerson", "person", sandboxPeople[sandboxViewer]).map((row) =>
        linkId(row, "plan")
      )
    );
    return (
      kind !== "songs" ||
      all("Item", "song", id ?? "").some((item) =>
        plans.has(linkId(item, "plan"))
      )
    );
  };

  const readAsViewer = (path: readonly string[], url: URL): Response => {
    const me = find("Person", sandboxPeople[sandboxViewer]);
    if (path[0] === "me" && me !== undefined) {
      const attributes = {
        ...me.attributes,
        max_plan_permissions: "Scheduled Viewer",
        song_permissions: "Scheduled Viewer",
      };
      return Response.json({ data: { ...me, attributes } });
    }
    return viewerMayRead(path)
      ? read(path, url)
      : Response.json({ errors: [{ title: "Forbidden" }] }, { status: 403 });
  };

  const respond = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const path = url.pathname
      .replace(/^\/people\/v2/u, SERVICES)
      .slice(SERVICES.length)
      .split("/")
      .filter((part) => part !== "");
    if (request.method === "GET") {
      return request.headers.get("Authorization") === VIEWER_AUTHORIZATION
        ? readAsViewer(path, url)
        : read(path, url);
    }
    writes.push(`${request.method} ${url.pathname}`);
    if (request.url === UPLOAD_URL) {
      return Response.json({
        data: [{ type: "File", id: "us1-1620", attributes: {} }],
      });
    }
    const row = find(TYPES.get(path.at(-2) ?? "") ?? "", path.at(-1) ?? "");
    const ignored =
      behavior.ignoredWrite !== undefined &&
      `${request.method} ${url.pathname}`.includes(behavior.ignoredWrite);
    if (request.method === "DELETE") {
      if (row !== undefined && !ignored) {
        remove(row);
      }
      return new Response(null, { status: row === undefined ? 404 : 204 });
    }
    const { data: body } = Schema.decodeUnknownSync(bodySchema)(
      await request.json()
    );
    if (request.method === "POST") {
      return create(path, body, url);
    }
    if (row === undefined) {
      return new Response(null, { status: 404 });
    }
    if (row.type === "NeededPosition" && body.relationships?.time) {
      return Response.json(
        { errors: [{ detail: "time_id cannot be assigned" }] },
        { status: 422 }
      );
    }
    if (!ignored) {
      apply(row, body);
    }
    return answer(row, url);
  };

  const send = async (input: RequestInfo | URL, init?: RequestInit) =>
    await respond(new Request(input, init));
  return {
    fetch: send,
    writes,
    turnOnSignups,
  };
};

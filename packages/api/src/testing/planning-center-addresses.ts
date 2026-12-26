/**
 * Every Planning Center address the API uses, by method, with the parameters it may carry. The
 * fake Planning Centers in tests refuse anything else, so an address the real one redirects or
 * does not have fails a test instead of production. Add an entry only once the address is in
 * `docs/planning-center-api`; `lint/planning-center-addresses.test.ts` checks that it is, and
 * `bun run pc:check-addresses` reads each `GET` once from the real Planning Center.
 */

/** What an address accepts beyond paging and sparse fieldsets. */
export interface AddressParameters {
  readonly include?: readonly string[];
  /** Without the hyphen that reverses it. */
  readonly order?: readonly string[];
  /** The API reference in `docs/planning-center-api` leaves filters out; each is used live. */
  readonly filter?: readonly string[];
  /** Any other parameter, by its whole name. */
  readonly other?: readonly string[];
}

export interface PlanningCenterAddress extends AddressParameters {
  readonly method: "GET" | "POST" | "PATCH" | "DELETE";
  /** `{name}` stands for one record's id. */
  readonly path: string;
}

const PLAN = "/services/v2/service_types/{service_type}/plans/{plan}";
const ITEM = `${PLAN}/items/{item}`;
const PERSON = "/services/v2/people/{person}";
const POSITION_ASSIGNMENTS =
  "/services/v2/service_types/{service_type}/team_positions/{team_position}/person_team_position_assignments";
const SONG = "/services/v2/songs/{song}";
const ARRANGEMENT = `${SONG}/arrangements/{arrangement}`;
const TEAM = "/services/v2/teams/{team}";

/** Where a file goes before a record can use it; `docs/overview/file-uploads`, not a vertex. */
const UPLOAD = "/v2/files";

const NEW_ITEM_INCLUDES = ["song", "arrangement", "key"];
const ITEM_INCLUDES = [
  ...NEW_ITEM_INCLUDES,
  "item_notes",
  "item_times",
  "item_assignments",
];

const get = (
  path: string,
  parameters: AddressParameters = {}
): PlanningCenterAddress => ({ method: "GET", path, ...parameters });

const write = (
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  parameters: AddressParameters = {}
): PlanningCenterAddress => ({ method, path, ...parameters });

/** A collection comes before the records under it, so a live check can learn their ids. */
export const planningCenterAddresses: readonly PlanningCenterAddress[] = [
  get("/people/v2/me", { include: ["emails"] }),
  get("/people/v2/people", {
    order: ["last_name", "first_name"],
    other: ["where[search_name]"],
  }),
  get("/services/v2"),
  get("/services/v2/me"),
  get("/services/v2/service_types"),
  get("/services/v2/service_types/{service_type}/item_note_categories"),
  get("/services/v2/service_types/{service_type}/plan_templates"),
  get("/services/v2/service_types/{service_type}/team_positions", {
    include: ["team"],
  }),
  get(POSITION_ASSIGNMENTS, { include: ["person", "team_position"] }),
  get("/services/v2/service_types/{service_type}/plans", {
    include: ["plan_times"],
    order: ["sort_date"],
    filter: ["after", "before"],
    other: ["after", "before"],
  }),
  get(PLAN, { include: ["series"] }),
  get(`${PLAN}/all_attachments`),
  get(`${PLAN}/all_attachments/{attachment}`),
  get(`${PLAN}/items`, { include: ITEM_INCLUDES }),
  get(ITEM, { include: ITEM_INCLUDES }),
  get(`${PLAN}/needed_positions`, { include: ["team"] }),
  get(`${PLAN}/notes`, {
    include: ["plan_note_category"],
    order: ["created_at"],
  }),
  get(`${PLAN}/plan_times`, {
    include: ["split_team_rehearsal_assignments"],
    order: ["starts_at"],
  }),
  get(`${PLAN}/team_members`, { include: ["person", "team", "plan"] }),
  get("/services/v2/series/{series}/plans/{plan}/needed_positions", {
    include: ["team"],
  }),
  get("/services/v2/teams", {
    include: ["people", "team_leaders", "service_types"],
  }),
  get(`${TEAM}/person_team_position_assignments`, {
    include: ["team_position"],
  }),
  get(`${TEAM}/team_positions`),
  get(PERSON),
  get(`${PERSON}/available_signups`),
  get(`${PERSON}/available_signups/{available_signup}/signup_sheets`, {
    include: ["signup_sheet_metadata"],
  }),
  get(`${PERSON}/blockouts`),
  get(`${PERSON}/blockouts/{blockout}/blockout_dates`),
  get(`${PERSON}/person_team_position_assignments`, {
    include: ["team_position", "team_position.team"],
  }),
  get(`${PERSON}/plan_people`, { include: ["plan", "team"] }),
  get(`${PERSON}/schedules`, {
    include: ["plan_times"],
    order: ["starts_at"],
    filter: ["after", "with_declined", "not_across_organizations"],
    other: ["after"],
  }),
  get(`${PERSON}/team_leaders`),
  get("/services/v2/songs", { order: ["title"] }),
  get(SONG),
  get(`${SONG}/attachments`),
  get(`${SONG}/last_scheduled_item`, {
    include: ["arrangement", "key"],
    other: ["service_type"],
  }),
  get(`${SONG}/song_schedules`, {
    order: ["plan_sort_date"],
    filter: ["after", "before"],
    other: ["after", "before"],
  }),
  get(`${SONG}/arrangements`, { include: ["keys"] }),
  get(ARRANGEMENT, { include: ["keys"] }),
  get(`${ARRANGEMENT}/attachments`),
  get(`${ARRANGEMENT}/keys/{key}/attachments`),

  write("POST", "/services/v2/service_types/{service_type}/create_plans"),
  write(
    "PATCH",
    "/services/v2/service_types/{service_type}/plan_times/{plan_time}"
  ),
  write(
    "DELETE",
    "/services/v2/service_types/{service_type}/plan_times/{plan_time}"
  ),
  write("PATCH", PLAN),
  write("POST", `${PLAN}/all_attachments/{attachment}/open`),
  write("POST", `${PLAN}/all_attachments/{attachment}/preview`),
  write("POST", `${PLAN}/item_reorder`),
  write("POST", `${PLAN}/items`, { include: NEW_ITEM_INCLUDES }),
  write("PATCH", ITEM, { include: ITEM_INCLUDES }),
  write("DELETE", ITEM),
  write("POST", `${ITEM}/item_notes`),
  write("PATCH", `${ITEM}/item_notes/{item_note}`),
  write("DELETE", `${ITEM}/item_notes/{item_note}`),
  write("POST", `${ITEM}/item_assignments`),
  write("DELETE", `${ITEM}/item_assignments/{item_assignment}`),
  write("POST", `${PLAN}/needed_positions`),
  write("PATCH", `${PLAN}/needed_positions/{needed_position}`),
  write("DELETE", `${PLAN}/needed_positions/{needed_position}`),
  write("POST", `${PLAN}/plan_times`),
  write("POST", `${PLAN}/team_members`),
  write("PATCH", `${PLAN}/team_members/{plan_person}`),
  write("DELETE", `${PLAN}/team_members/{plan_person}`),
  write(
    "POST",
    `${PERSON}/available_signups/{available_signup}/signup_sheets/{signup_sheet}/accept`
  ),
  write("POST", POSITION_ASSIGNMENTS),
  write("PATCH", `${POSITION_ASSIGNMENTS}/{person_team_position_assignment}`),
  write("DELETE", `${POSITION_ASSIGNMENTS}/{person_team_position_assignment}`),
  write("POST", `${PERSON}/blockouts`),
  write("DELETE", `${PERSON}/blockouts/{blockout}`),
  write("PATCH", `${PERSON}/plan_people/{plan_person}`),
  write("DELETE", `${PERSON}/plan_people/{plan_person}`),
  write("POST", `${PERSON}/schedules/{schedule}/accept`),
  write("POST", `${PERSON}/schedules/{schedule}/decline`),
  write("POST", "/services/v2/songs"),
  write("PATCH", SONG),
  write("POST", `${SONG}/attachments/{attachment}/open`),
  write("POST", `${SONG}/arrangements`, { include: ["keys"] }),
  write("PATCH", ARRANGEMENT, { include: ["keys"] }),
  write("POST", `${ARRANGEMENT}/keys`),
  write("PATCH", `${ARRANGEMENT}/keys/{key}`),
  // On upload.planningcenteronline.com.
  write("POST", UPLOAD),
  write("POST", `${ARRANGEMENT}/attachments`),
  write("POST", `${ARRANGEMENT}/keys/{key}/attachments`),
  write("DELETE", `${ARRANGEMENT}/attachments/{attachment}`),
  write("DELETE", `${ARRANGEMENT}/keys/{key}/attachments/{attachment}`),
  write("POST", `${ARRANGEMENT}/attachments/{attachment}/open`),
  write("POST", `${ARRANGEMENT}/keys/{key}/attachments/{attachment}/open`),
];

const isPlaceholder = (segment: string): boolean => segment.startsWith("{");

/** A listed word wins over an id, so `/people/me` is not read as a person. */
const matchesPath = (template: string, pathname: string): boolean => {
  const expected = template.split("/");
  const segments = pathname.split("/");
  return (
    expected.length === segments.length &&
    expected.every((segment, index) =>
      isPlaceholder(segment)
        ? segments[index] !== "" && segments[index] !== "me"
        : segment === segments[index]
    )
  );
};

export const findPlanningCenterAddress = (
  method: string,
  pathname: string
): PlanningCenterAddress | undefined =>
  planningCenterAddresses.find(
    (address) =>
      address.method === method && matchesPath(address.path, pathname)
  );

const PAGING = new Set(["per_page", "offset"]);

const refusedParameter = (
  address: PlanningCenterAddress,
  name: string,
  value: string
): string | null => {
  if (PAGING.has(name) || /^fields\[\w+\]$/u.test(name)) {
    return null;
  }
  if (name === "include" || name === "order" || name === "filter") {
    const known = address[name] ?? [];
    const refused = value
      .split(",")
      .find(
        (part) =>
          !known.includes(name === "order" ? part.replace(/^-/u, "") : part)
      );
    return refused === undefined ? null : `${name}=${refused}`;
  }
  return address.other?.includes(name) === true ? null : name;
};

/** Why the real Planning Center would not answer a request as asked, or null when it would. */
export const planningCenterRefusal = (
  method: string,
  url: URL
): string | null => {
  const address = findPlanningCenterAddress(method, url.pathname);
  if (address === undefined) {
    return `${method} ${url.pathname} is not a Planning Center address in planning-center-addresses.ts`;
  }
  for (const [name, value] of url.searchParams) {
    const refused = refusedParameter(address, name, value);
    if (refused !== null) {
      return `${method} ${address.path} does not take ${refused} in planning-center-addresses.ts`;
    }
  }
  return null;
};

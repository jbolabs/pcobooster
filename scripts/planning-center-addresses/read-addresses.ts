/**
 * Reads each `GET` address in `planningCenterAddresses` once from Planning Center and says which
 * it redirects or refuses. It only ever sends `GET`, takes the ids it needs from the answers
 * before, and reports addresses without ids or anything the answers hold.
 */
import { planningCenterAddresses } from "@pcobooster/api/testing/planning-center-addresses";
import type { PlanningCenterAddress } from "@pcobooster/api/testing/planning-center-addresses";
import { Schema } from "effect";

const ORIGIN = "https://api.planningcenteronline.com";
const OK = 200;
const NOT_FOUND = 404;
const DAY_MS = 86_400_000;
const DAYS_BACK = 60;
/** How many parents to try for one that has the records later addresses need. */
const MAX_PARENTS = 5;

const recordSchema = Schema.Struct({ id: Schema.String, type: Schema.String });
const answerSchema = Schema.Struct({
  data: Schema.Union([recordSchema, Schema.Array(recordSchema)]),
  included: Schema.optional(Schema.Array(recordSchema)),
});
const decodeAnswer = Schema.decodeUnknownSync(answerSchema);

export interface AddressReading {
  readonly address: string;
  readonly result:
    | { readonly kind: "answered" }
    | { readonly kind: "refused"; readonly status: number }
    | { readonly kind: "skipped"; readonly missing: string };
}

/** `PlanNote` as the placeholder in a path names it: `plan_note`. */
const placeholderName = (type: string): string =>
  type.replaceAll(/(?<=[a-z])(?=[A-Z])/gu, "_").toLowerCase();

const placeholders = (path: string): string[] =>
  [...path.matchAll(/\{(?<name>\w+)\}/gu)].map(([, name = ""]) => name);

/** The placeholder whose ids a collection lists, when a later address needs one. */
const taughtBy = ({ path }: PlanningCenterAddress): string | undefined =>
  planningCenterAddresses
    .filter((address) => address.method === "GET")
    .map((address) =>
      address.path.startsWith(`${path}/{`)
        ? placeholders(address.path.slice(path.length))[0]
        : undefined
    )
    .find((name) => name !== undefined);

/** Every parameter the address takes; `after` and `before` are asked for one at a time. */
const queries = (
  address: PlanningCenterAddress,
  known: ReadonlyMap<string, readonly string[]>,
  now: Date
): URLSearchParams[] => {
  const common = new URLSearchParams();
  if (!/\/(?:v2|me)$|\}$/u.test(address.path)) {
    common.set("per_page", "5");
  }
  if (address.include !== undefined) {
    common.set("include", address.include.join(","));
  }
  if (address.order !== undefined) {
    common.set("order", address.order.join(","));
  }
  if (address.other?.includes("where[search_name]") === true) {
    common.set("where[search_name]", "a");
  }
  if (address.other?.includes("service_type") === true) {
    common.set("service_type", known.get("service_type")?.[0] ?? "");
  }
  const days = {
    after: new Date(now.getTime() - DAYS_BACK * DAY_MS),
    before: now,
  };
  const { filter = [] } = address;
  const alone = filter.filter((name) => name !== "after" && name !== "before");
  const dated = (["after", "before"] as const).filter((name) =>
    filter.includes(name)
  );
  return dated.length === 0
    ? [common]
    : dated.map((name) => {
        const query = new URLSearchParams(common);
        query.set("filter", [name, ...alone].join(","));
        query.set(name, days[name].toISOString().slice(0, 10));
        return query;
      });
};

export const readAddresses = async (
  authorization: string,
  fetch: typeof globalThis.fetch,
  now: Date = new Date()
): Promise<AddressReading[]> => {
  /** Ids to fill each placeholder with, best first. */
  const known = new Map<string, readonly string[]>();
  const learn = (name: string, ids: readonly string[]): void => {
    if (!known.has(name) && ids.length > 0) {
      known.set(name, ids);
    }
  };

  /** Reads the address once per query; the last status that was not an answer wins. */
  const read = async (address: PlanningCenterAddress) => {
    const path = address.path.replaceAll(
      /\{(?<name>\w+)\}/gu,
      (_match, name: string) => known.get(name)?.[0] ?? ""
    );
    let status = OK;
    const rows: string[] = [];
    for (const query of queries(address, known, now)) {
      // eslint-disable-next-line no-await-in-loop -- One at a time, to stay under the rate limit.
      const response = await fetch(`${ORIGIN}${path}?${query.toString()}`, {
        headers: {
          Authorization: authorization,
          "User-Agent": "pcobooster.com address check",
          "X-PCO-API-Version": "2018-11-01",
        },
        redirect: "manual",
      });
      if (response.status !== OK) {
        ({ status } = response);
        continue;
      }
      // eslint-disable-next-line no-await-in-loop -- As above.
      const { data, included = [] } = decodeAnswer(await response.json());
      if ("id" in data) {
        for (const { type, id } of [data, ...included]) {
          learn(placeholderName(type), [id]);
        }
      } else {
        rows.push(...data.map(({ id }) => id));
      }
    }
    return { status, rows };
  };

  const readings: AddressReading[] = [];
  for (const address of planningCenterAddresses) {
    if (address.method !== "GET") {
      continue;
    }
    const names = placeholders(address.path);
    const missing = names.find((name) => !known.has(name));
    if (missing !== undefined) {
      readings.push({
        address: address.path,
        result: { kind: "skipped", missing },
      });
      continue;
    }
    const taught = taughtBy(address);
    // eslint-disable-next-line no-await-in-loop -- Later addresses need this one's ids.
    let { status, rows } = await read(address);
    const parent = names.at(-1);
    if (taught !== undefined && parent !== undefined && !known.has(taught)) {
      const parents = known.get(parent) ?? [];
      for (const [index] of parents.slice(1, MAX_PARENTS).entries()) {
        if (status !== OK || rows.length > 0) {
          break;
        }
        known.set(parent, parents.slice(index + 1));
        // eslint-disable-next-line no-await-in-loop -- As above.
        ({ status, rows } = await read(address));
      }
    }
    if (taught !== undefined) {
      learn(taught, rows);
    }
    // A song that was never on a plan of this service type has no last item.
    const answered =
      status === OK ||
      (status === NOT_FOUND && address.path.endsWith("/last_scheduled_item"));
    readings.push({
      address: address.path,
      result: answered ? { kind: "answered" } : { kind: "refused", status },
    });
  }
  return readings;
};

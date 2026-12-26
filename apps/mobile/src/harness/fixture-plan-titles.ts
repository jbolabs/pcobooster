import { updatePlanInputSchema } from "@pcobooster/contracts/http/catalog";
import { Schema } from "effect";
import type { Json } from "effect/Schema";

type JsonObject = Readonly<Record<string, Json>>;
const isList = Schema.is(Schema.Array(Schema.Json));
const isText = Schema.is(Schema.String);
const isObject = (value: Json): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const PLAN_READS = new Set([
  "catalog.plan",
  "catalog.plans",
  "catalog.planWindow",
  "catalog.adjacentPlans",
]);

/** Remembers edited plan titles and shows them in every later read of the plan. */
export const makeFixturePlanTitles = () => {
  const edits = new Map<string, JsonObject>();
  return (tag: string, payload: Json, answer: Json, account: string): Json => {
    if (tag === "catalog.updatePlan") {
      const { planId, title, seriesTitle } = Schema.decodeUnknownSync(
        updatePlanInputSchema
      )(payload);
      const key = `${account}:${planId}`;
      const saved = {
        ...edits.get(key),
        ...(title === undefined ? undefined : { title }),
        ...(seriesTitle === undefined ? undefined : { seriesTitle }),
      };
      edits.set(key, saved);
      return { title: "", seriesTitle: "", ...saved };
    }
    if (!PLAN_READS.has(tag)) {
      return answer;
    }
    const retitle = (value: Json): Json => {
      if (!isObject(value) || !isText(value.id)) {
        return value;
      }
      const plan: JsonObject = value;
      return { ...plan, ...edits.get(`${account}:${value.id}`) };
    };
    return isList(answer) ? answer.map(retitle) : retitle(answer);
  };
};

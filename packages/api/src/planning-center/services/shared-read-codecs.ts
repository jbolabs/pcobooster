import { pcResourcesSchema } from "@pcobooster/api/planning-center/resource-schemas";
import type { SharedReadCodec } from "@pcobooster/api/planning-center/services/shared-read-store";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Option, Schema } from "effect";

/**
 * Stored JSON text read through `schema`; anything malformed or unexpected is `null`. Values are
 * written as plain JSON, which these schemas' encoded forms are.
 */
const storedCodec = <Value>(
  schema: Schema.Codec<Value, unknown>
): SharedReadCodec<Value> => {
  const decode = Schema.decodeUnknownOption(Schema.fromJsonString(schema));
  return {
    encode: (value) => JSON.stringify(value),
    decode: (stored) => Option.getOrNull(decode(stored)),
  };
};

/** Resources are validated like a fresh Planning Center response. */
export const resourceListCodec: SharedReadCodec<PCResource[]> =
  storedCodec(pcResourcesSchema);

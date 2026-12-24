import { assistantsListInputSchema } from "@pcobooster/contracts/http/assistants";
import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";
import { Schema } from "effect";

import { serverCall } from "@/server/server-api";

/** The connected assistants, and the one asking to connect, for the page's first paint. */
export const getAssistantConnections = createServerFn({ method: "GET" })
  .validator(Schema.toStandardSchemaV1(assistantsListInputSchema))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return await serverCall(
      {
        api: env.API,
        cookie: getRequest().headers.get("cookie") ?? undefined,
        productOrigin: env.PRODUCT_ORIGIN,
      },
      (api) => api.assistants.list({ query: data })
    );
  });

import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { forwardRequest } from "@/server/passthrough";

/** How an AI assistant finds sign-in: the API Worker serves the OAuth discovery documents. */
export const Route = createFileRoute("/.well-known/$")({
  server: {
    handlers: {
      GET: async ({ request }) => await forwardRequest(env.API, request),
    },
  },
});

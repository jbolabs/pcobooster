import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { forwardRequest } from "@/server/passthrough";

/** Where AI assistants read songs and plans; the API Worker checks each call's token. */
export const Route = createFileRoute("/mcp")({
  server: {
    handlers: {
      ANY: async ({ request }) => await forwardRequest(env.API, request),
    },
  },
});

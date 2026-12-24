import { createFileRoute } from "@tanstack/react-router";

import { marketingPageHandlers } from "@/server/marketing-page";

export const Route = createFileRoute("/support")({
  server: { handlers: marketingPageHandlers("/marketing/support.html") },
});

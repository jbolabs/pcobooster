import type { AnyRoute, AnyRouter } from "@tanstack/react-router";

import type { requestScheduler } from "@/lib/request-priority";

/** Pages in the app shell, and the live view, which fills the window by itself. */
const PRODUCT_PAGES = /^\/(?:_app|services)\//u;

/**
 * Loads the code of every product page behind what the person is waiting on. A page whose code
 * is already here opens without a connection. Without it, a link followed offline ends on the
 * browser's own error page, along with any change still waiting to save.
 */
export const loadPagesAhead = async (
  router: Pick<AnyRouter, "routesById" | "loadRouteChunk">,
  { runSpeculative }: Pick<typeof requestScheduler, "runSpeculative">,
  signal: AbortSignal
): Promise<void> => {
  const loads: Promise<void>[] = [];
  const routes: Record<string, AnyRoute> = router.routesById;
  for (const [id, route] of Object.entries(routes)) {
    if (PRODUCT_PAGES.test(id)) {
      loads.push(
        runSpeculative(async () => {
          await router.loadRouteChunk(route);
        }, signal)
      );
    }
  }
  await Promise.all(loads);
};

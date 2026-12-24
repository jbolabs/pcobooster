import { useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

import { pageTitle } from "@/lib/page-title";

/**
 * Names the tab after what the page shows once that is known; until then (null) it keeps the
 * route's own title. Never pass a person's name: session replay records the document title,
 * outside the reach of `ReplayMask`.
 */
export const usePageTitle = (name: string | null): void => {
  const routeTitle = useRouterState({
    select: ({ matches }) =>
      matches
        .flatMap((match) => match.meta ?? [])
        .findLast((tag) => tag?.title !== undefined)?.title,
  });
  // Runs again when the route's title changes, since that write replaces this one.
  useEffect(() => {
    const title = name === null ? routeTitle : pageTitle(name);
    if (title !== undefined) {
      document.title = title;
    }
  }, [name, routeTitle]);
};

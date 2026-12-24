import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { useProductClient } from "../../../app-shell/queries";
import { useReadVisibility } from "../../../app-shell/visible-queries";
import type { PlanIds } from "../reads";
import { planFilesRead } from "./reads";

/** The plan's files, reading page after page while the screen shows. */
export const usePlanFiles = (ids: PlanIds) => {
  const context = useProductClient();
  const visible = useReadVisibility();
  const query = useInfiniteQuery({
    ...planFilesRead(context, ids),
    enabled: visible,
    subscribed: visible,
  });
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = query;
  useEffect(() => {
    if (visible && hasNextPage && !isFetchingNextPage && !isError) {
      void fetchNextPage();
    }
  }, [visible, hasNextPage, isFetchingNextPage, isError, fetchNextPage]);
  return query;
};

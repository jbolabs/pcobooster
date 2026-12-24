import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { LoadErrorAlert } from "@/components/load-error";
import { cn } from "@/lib/utils";

export type ReadQueryState<T> = Pick<
  UseQueryResult<T>,
  "data" | "error" | "isFetching" | "refetch"
>;

/** A failed refresh keeps its last data visible; a failed first read never looks empty. */
export const QueryDataBoundary = ({
  query,
  title,
  children,
  className,
}: {
  query: ReadQueryState<unknown>;
  title: string;
  children: ReactNode;
  className?: string;
}): ReactNode => {
  if (query.error === null) {
    return children;
  }
  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <LoadErrorAlert
        title={title}
        error={query.error}
        retrying={query.isFetching}
        onRetry={() => {
          void query.refetch();
        }}
      />
      {query.data === undefined ? null : children}
    </div>
  );
};

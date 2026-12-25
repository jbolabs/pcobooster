import { lazy, Suspense, useCallback, useState } from "react";
import type { ReactNode } from "react";

import { LeaderSearchContext } from "@/components/schedule/leader-search-context";
import type { PickerSeat } from "@/components/schedule/seat-picker";

const LeaderSearchDialog = lazy(
  async () => await import("@/components/schedule/leader-search-dialog")
);

export const LeaderSearchProvider = ({ children }: { children: ReactNode }) => {
  const [search, setSearch] = useState<{
    readonly seat: PickerSeat;
    readonly open: boolean;
    /** Each opening starts over. */
    readonly count: number;
  } | null>(null);
  const openSearch = useCallback((seat: PickerSeat) => {
    setSearch((last) => ({ seat, open: true, count: (last?.count ?? 0) + 1 }));
  }, []);
  return (
    <LeaderSearchContext value={openSearch}>
      {children}
      {search === null ? null : (
        <Suspense>
          <LeaderSearchDialog
            key={search.count}
            seat={search.seat}
            open={search.open}
            onOpenChange={(open) => {
              setSearch((last) => (last === null ? null : { ...last, open }));
            }}
          />
        </Suspense>
      )}
    </LeaderSearchContext>
  );
};

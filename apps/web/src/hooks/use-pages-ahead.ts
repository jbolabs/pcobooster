import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { loadPagesAhead } from "@/lib/ready-pages";
import { requestScheduler } from "@/lib/request-priority";

/** New plan also opens from search, on any page. */
const loadNewPlan = async () => {
  await import("@/components/command-palette/palette-new-plan");
};

/** Keeps every product page ready to open, even once the connection drops. */
export const usePagesAhead = () => {
  const router = useRouter();
  useEffect(() => {
    const leaving = new AbortController();
    void loadPagesAhead(router, requestScheduler, leaving.signal);
    void requestScheduler.runSpeculative(loadNewPlan, leaving.signal);
    return () => {
      leaving.abort();
    };
  }, [router]);
};

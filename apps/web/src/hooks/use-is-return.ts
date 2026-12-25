import { useRouter } from "@tanstack/react-router";

import { visitTrailOf } from "@/lib/visit-trail";

/** Whether Back or Forward led to this page, which then scrolls to where it was left. */
export const useIsReturn = (): boolean =>
  visitTrailOf(useRouter().history).isReturn();

import { useLocation, useRouter } from "@tanstack/react-router";

import { visitTrailOf } from "@/lib/visit-trail";

/** The page a plan goes back up to: My schedule when it was opened there, otherwise Services. */
export const usePlanParent = () => {
  const { history } = useRouter();
  const openedFromMySchedule = useLocation({
    select: () => visitTrailOf(history).stepsUpTo("/my-schedule") !== null,
  });
  return openedFromMySchedule
    ? ({ to: "/my-schedule", label: "My schedule" } as const)
    : ({ to: "/services", label: "Services" } as const);
};

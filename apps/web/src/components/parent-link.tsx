import { Link, useRouter } from "@tanstack/react-router";
import type { ComponentProps } from "react";

import { isPlainClick } from "@/lib/plain-click";
import { visitTrailOf } from "@/lib/visit-trail";

/**
 * Up from a page to the list it was opened from: back to where that list was, with its search
 * and scroll. A page reached another way opens the list afresh.
 */
export const ParentLink = ({
  to,
  onClick,
  ...props
}: Omit<ComponentProps<"a">, "href"> & {
  to: "/services" | "/people" | "/songs" | "/my-schedule";
}) => {
  const router = useRouter();
  return (
    <Link
      {...props}
      to={to}
      // A page below the list is not the list, so the link is not `aria-current`.
      activeOptions={{ exact: true }}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !isPlainClick(event)) {
          return;
        }
        const steps = visitTrailOf(router.history).stepsUpTo(to);
        if (steps !== null) {
          event.preventDefault();
          router.history.go(steps);
        }
      }}
    />
  );
};

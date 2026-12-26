import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button-variants";
import { useSectionAccess } from "@/hooks/use-planning-center-access";

/** A service type's sets side by side; nothing for someone who can’t open Songs. */
export const SetsLink = ({
  serviceTypeId,
  size,
  children,
}: {
  serviceTypeId: string;
  size?: "sm";
  children: ReactNode;
}) =>
  useSectionAccess().songs ? (
    <Link
      to="/songs"
      search={{ view: "sets", type: serviceTypeId }}
      className={buttonVariants({ variant: "ghost", size })}
    >
      {children}
    </Link>
  ) : null;

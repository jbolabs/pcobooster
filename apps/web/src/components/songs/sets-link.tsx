import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button-variants";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";

/** A service type's sets side by side; nothing where songs have no pages. */
export const SetsLink = ({
  serviceTypeId,
  size,
  children,
}: {
  serviceTypeId: string;
  size?: "sm";
  children: ReactNode;
}) =>
  useFeatureEnabled("chordCharts") ? (
    <Link
      to="/songs"
      search={{ view: "sets", type: serviceTypeId }}
      className={buttonVariants({ variant: "ghost", size })}
    >
      {children}
    </Link>
  ) : null;

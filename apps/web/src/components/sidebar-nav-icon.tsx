import type { Icon } from "@pcobooster/ui/icons";

import { cn } from "@/lib/utils";

export const SidebarNavIcon = ({
  icon: NavIcon,
  className,
}: {
  icon: Icon;
  className?: string;
}) => <NavIcon className={cn("size-[1.125rem] shrink-0", className)} />;

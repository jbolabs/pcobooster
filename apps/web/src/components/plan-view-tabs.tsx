import { Link } from "@tanstack/react-router";

import { planViewIcons } from "@/components/plan-view-icons";
import { SidebarNavIcon } from "@/components/sidebar-nav-icon";
import { usePlanRoute } from "@/hooks/use-plan-route";
import { useEnabledPlanViews } from "@/hooks/use-plan-views";
import {
  getPlanViewLabel,
  phonePlanViews,
  phonePlanViewTab,
} from "@/lib/app-routes";
import { cn } from "@/lib/utils";

/** With large text the row scrolls, and the open view may sit past its edge. */
const showTab = (tab: HTMLAnchorElement | null) => {
  tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
};

/**
 * The phone's plan view switcher: one even row of icon-over-label tabs pinned
 * under the plan header, so every view is a single tap away. Assign has no tab:
 * it opens from a Lineup position and keeps Lineup selected.
 */
export const MobilePlanViewTabs = () => {
  const planRoute = usePlanRoute();
  const views = useEnabledPlanViews(phonePlanViews);
  if (planRoute === null) {
    return null;
  }
  const activeTab = phonePlanViewTab(planRoute.view);
  return (
    <nav
      aria-label="Plan views"
      className="bg-background border-border/50 grid auto-cols-fr grid-flow-col border-b px-2 max-[22rem]:flex max-[22rem]:justify-between max-[22rem]:px-1 max-[19rem]:gap-2 max-[19rem]:overflow-x-auto max-[19rem]:overscroll-x-contain"
    >
      {views.map((view) => {
        const active = activeTab === view;
        return (
          <Link
            key={view}
            ref={active ? showTab : undefined}
            to="/services/$serviceTypeId/plans/$planId/$view"
            params={{ ...planRoute, view }}
            // Keeps the selected slot across views.
            search
            replace
            aria-current={active ? "page" : undefined}
            data-tour={`plan-view-${view}`}
            className={cn(
              "focus-visible:ring-ring/50 relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-md text-xs font-medium outline-none select-none focus-visible:ring-2",
              active ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <SidebarNavIcon icon={planViewIcons[view]} className="size-5" />
            {getPlanViewLabel(view)}
            {active ? (
              <span
                aria-hidden
                className="bg-foreground absolute inset-x-3 -bottom-px h-0.5 rounded-full max-[22rem]:inset-x-0 max-[19rem]:bottom-0"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
};

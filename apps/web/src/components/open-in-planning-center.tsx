import { PlanningCenterServicesIcon } from "@/components/planning-center-services-icon";
import { buttonVariants } from "@/components/ui/button-variants";
import { HoverLabel } from "@/components/ui/hover-card";

/** The way to a plan, song or person in Planning Center, last in its page's header. */
export const OpenInPlanningCenter = ({ href }: { href: string }) => (
  <HoverLabel
    label="Open in Planning Center"
    side="bottom"
    align="end"
    sideOffset={8}
    trigger={
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open in Planning Center"
        className={buttonVariants({
          variant: "outline",
          size: "icon-sm",
          className: "shrink-0",
        })}
      />
    }
  >
    <PlanningCenterServicesIcon className="size-4" />
  </HoverLabel>
);

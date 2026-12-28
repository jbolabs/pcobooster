import { ChevronLeft } from "@pcobooster/ui/icons";

import { MobileHeader } from "@/components/mobile-menu";
import { ParentLink } from "@/components/parent-link";
import { MobilePlanViewTabs } from "@/components/plan-view-tabs";
import { PlanHeaderSkeleton } from "@/components/schedule/schedule-skeletons";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlanParent } from "@/hooks/use-plan-parent";

const servicesBackClassName = buttonVariants({
  variant: "ghost",
  size: "icon-lg",
  className: "-ml-2",
});

/** Phones go up one level: from a position to the position list, then to where the plan was opened. */
export const MobilePlanBack = ({ onBack }: { onBack: (() => void) | null }) => {
  const parent = usePlanParent();
  return onBack ? (
    <Button
      type="button"
      variant="ghost"
      size="icon-lg"
      aria-label="Back to lineup"
      className="-ml-2"
      onClick={onBack}
    >
      <ChevronLeft className="size-6" aria-hidden />
    </Button>
  ) : (
    <ParentLink
      to={parent.to}
      aria-label={`Back to ${parent.label}`}
      className={servicesBackClassName}
    >
      <ChevronLeft className="size-6" aria-hidden />
    </ParentLink>
  );
};

/** The plan header before the plan is known; phones already get Back, the menu, and the views. */
export const PlanHeaderFallback = () => (
  <>
    <MobileHeader className="-mx-4" subbar={<MobilePlanViewTabs />}>
      <MobilePlanBack onBack={null} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Skeleton variant="text" className="h-4 w-40" />
        <Skeleton variant="text" className="h-3 w-28" />
      </div>
    </MobileHeader>
    <div className="max-md:hidden">
      <PlanHeaderSkeleton />
    </div>
  </>
);

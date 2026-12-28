import { Eye } from "@pcobooster/ui/icons";

import { useAccessReview } from "@/components/access/access-review";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { useAccountPanel } from "@/hooks/use-account-panel";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { planAccessLabel } from "@/lib/planning-center-access";
import type { DashboardView } from "@/lib/schedule-navigation";

/** Shown instead of the product when the account can't open Services at all. */
export const NoServicesAccess = () => {
  const { demo, isSigningOut, switchAccount } = useAccountPanel();
  return (
    <PageShell layout="center">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>Your account can’t open Planning Center Services</h1>
          </EmptyTitle>
          <EmptyDescription>
            pcobooster.com works on top of Services, so there’s nothing to show
            yet. Ask a Planning Center admin to give you access to Services,
            then come back.
          </EmptyDescription>
        </EmptyHeader>
        {demo ? null : (
          <Button
            variant="outline"
            disabled={isSigningOut}
            onClick={() => {
              void switchAccount();
            }}
          >
            Use a different account
          </Button>
        )}
      </Empty>
    </PageShell>
  );
};

/** Says up front, in a few words, what the person can't change on a plan view. */
export const PlanAccessNotice = ({
  serviceTypeId,
  view,
}: {
  serviceTypeId: string | null;
  view: DashboardView;
}) => {
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const { openReview, demo } = useAccessReview();
  // The demo is read-only anyway, and says so in its own badge.
  const label =
    abilities === null || demo ? null : planAccessLabel(view, abilities);
  return label === null ? null : (
    <Button
      variant="ghost"
      size="xs"
      className="shrink-0 self-start pointer-fine:-ml-2"
      onClick={openReview}
    >
      <Eye aria-hidden className="text-muted-foreground" />
      <span className="text-muted-foreground">{label}</span>
    </Button>
  );
};

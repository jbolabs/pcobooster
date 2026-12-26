import { OfflineStatus } from "@/components/offline-status";
import { Badge } from "@/components/ui/badge";
import { HoverLabel } from "@/components/ui/hover-card";
import { useAccountsQuery } from "@/hooks/use-account-panel";
import { presentationMode } from "@/lib/build-settings";

/** Visitors on a demo link need to know why nothing they change sticks. */
export const DemoBadge = () => {
  const { data } = useAccountsQuery();
  if (data?.demo !== true) {
    return null;
  }
  return (
    <HoverLabel
      label="Explore freely. Changes aren’t saved."
      side="bottom"
      align="end"
      sideOffset={8}
      trigger={<Badge variant="secondary" className="ml-auto" />}
    >
      Read-only demo
    </HoverLabel>
  );
};

export const PresentationModeBadge = () => (
  <span className="bg-status-scheduled/10 text-status-scheduled ml-auto shrink-0 rounded-md px-2 py-1 text-xs font-medium">
    <span className="md:hidden">Presenting</span>
    <span className="max-md:hidden">Presentation mode</span>
  </span>
);

/** What is unusual right now, at the right of a page's top row; nothing on an ordinary day. */
export const ShellStatus = () => (
  <>
    <OfflineStatus className="ml-auto shrink-0" />
    <DemoBadge />
    {presentationMode ? <PresentationModeBadge /> : null}
  </>
);

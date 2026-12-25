import { AppShell } from "@/components/app-shell";
import { BackToServices } from "@/components/back-to-services";
import { NotFoundMessage } from "@/components/not-found-message";
import { PageShell } from "@/components/page-shell";
import { usePageTitle } from "@/hooks/use-page-title";

const NotFoundContent = () => (
  <PageShell layout="center">
    <NotFoundMessage
      title="Page not found"
      description="This page doesn’t exist, or it isn’t available to you."
      action={<BackToServices />}
    />
  </PageShell>
);

/** Unknown product URLs keep the app's navigation. */
export const ProductNotFound = () => {
  usePageTitle("Page not found");
  return (
    <AppShell>
      <NotFoundContent />
    </AppShell>
  );
};

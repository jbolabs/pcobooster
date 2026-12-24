import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

const reloadPage = () => {
  window.location.reload();
};

/**
 * A page that crashed while rendering or loading its code. Reloading also fetches the
 * current build, which is the cure when a deploy replaced the code this tab was asking for.
 */
export const PageCrash = () => (
  <PageShell layout="center">
    <Empty role="alert">
      <EmptyHeader>
        <EmptyTitle>
          <h1>Something went wrong</h1>
        </EmptyTitle>
        <EmptyDescription>Reload the page to try again.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={reloadPage}>Reload</Button>
      </EmptyContent>
    </Empty>
  </PageShell>
);

/** The same message when the app shell itself couldn't load, so it fills the window. */
export const AppCrash = () => (
  <div className="flex min-h-dvh flex-col">
    <PageCrash />
  </div>
);

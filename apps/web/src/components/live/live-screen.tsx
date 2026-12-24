import type { ReactNode } from "react";

import { Spinner } from "@/components/ui/spinner";

/** The whole screen, dark whatever the theme: it's read on a stage or in a dim booth. */
export const LiveScreen = ({ children }: { children: ReactNode }) => (
  <main className="dark bg-background text-foreground fixed inset-0 flex flex-col overflow-y-auto overscroll-contain">
    {children}
  </main>
);

export const Centered = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-1 items-center justify-center p-6">{children}</div>
);

export const LiveScreenSkeleton = () => (
  <LiveScreen>
    <Centered>
      <Spinner aria-label="Loading the service" />
    </Centered>
  </LiveScreen>
);

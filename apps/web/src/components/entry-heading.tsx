import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** What a card outside the app asks for: signing in, the demo, and connecting an assistant. */
export const EntryHeading = ({
  title,
  centered = true,
  children,
}: {
  title: ReactNode;
  centered?: boolean;
  /** The sentence under the title. */
  children: ReactNode;
}) => (
  <div className={cn("flex flex-col gap-1.5", centered && "text-center")}>
    <h1 className="font-heading text-xl font-semibold tracking-tight text-balance">
      {title}
    </h1>
    <p className="text-muted-foreground text-pretty">{children}</p>
  </div>
);

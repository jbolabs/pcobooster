import type { ReactNode } from "react";

/** The name a page is about, such as a song or a person. Two lines at most. */
export const PageTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="line-clamp-2 text-xl font-semibold tracking-tight wrap-break-word md:text-2xl">
    {children}
  </h1>
);

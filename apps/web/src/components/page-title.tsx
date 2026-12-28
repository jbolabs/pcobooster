import type { ReactNode } from "react";

/** The name a page is about, such as a song or a person. Two lines at most. */
export const PageTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="type-page line-clamp-2 wrap-break-word">{children}</h1>
);

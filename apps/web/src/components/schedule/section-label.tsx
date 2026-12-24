import type { ReactNode } from "react";

/** Opens a list of people; the dates sit over the rows' day bars, which share their width. */

export const SectionLabel = ({
  title,
  count,
  dates,
}: {
  title: string;
  count: ReactNode;
  dates?: ReactNode;
}) => (
  <div className="bg-background sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-y-1.5 px-1 pt-1 pb-1.5 sm:px-5.25 @2xl/people:flex-nowrap @2xl/people:gap-4">
    <div className="flex min-w-0 flex-1 basis-full items-baseline gap-2 @2xl/people:basis-0">
      <h3 className="text-foreground text-sm font-medium">{title}</h3>
      <span className="text-muted-foreground text-sm tabular-nums">
        {count}
      </span>
    </div>
    {dates === undefined ? null : (
      <>
        <div className="basis-full @2xl/people:w-2/5 @2xl/people:shrink-0 @2xl/people:basis-auto">
          {dates}
        </div>
        <span className="w-54 shrink-0 @max-2xl/people:hidden" />
      </>
    )}
  </div>
);

import type { ReactNode } from "react";

/**
 * A working surface with its tools in a row along its top, so a tool sits over what it changes
 * and neighbouring panes line up: the two sides of the chart editor, and Practice's setlist and
 * stage. Without tools it is the surface alone.
 */
export const ChartPane = ({
  label,
  tools,
  children,
}: {
  label?: string;
  tools?: ReactNode;
  children: ReactNode;
}) => (
  <section
    aria-label={label}
    className="bg-input/30 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl"
  >
    {tools === undefined ? null : (
      <div className="border-border/40 flex min-h-11 shrink-0 flex-wrap items-center gap-1 border-b px-1.5 py-1 pointer-coarse:min-h-13">
        {tools}
      </div>
    )}
    {children}
  </section>
);

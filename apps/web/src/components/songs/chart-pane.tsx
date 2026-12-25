import type { ReactNode } from "react";

/**
 * A working surface with its tools in a row along its top, so a tool sits over what it changes
 * and neighbouring panes line up: the two sides of the chart editor, and Practice's setlist and
 * stage. Inside a `group/panes` marked `data-to-edge`, it runs off the bottom of the page like a list
 * does. Without tools it is the surface alone.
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
    className="bg-card ring-foreground/5 dark:ring-foreground/10 @container/pane flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl shadow-xs ring-1 group-data-to-edge/panes:md:rounded-b-none"
  >
    {tools === undefined ? null : (
      <div className="bg-muted/40 border-border/60 flex min-h-12 shrink-0 flex-wrap items-center gap-1 border-b px-1.5 py-1 pointer-coarse:min-h-13">
        {tools}
      </div>
    )}
    {children}
  </section>
);

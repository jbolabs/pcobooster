import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";

const panelVariants = cva(
  "group/panel text-foreground ring-foreground/5 dark:ring-foreground/10 flex min-w-0 flex-col overflow-hidden rounded-xl ring-1",
  {
    variants: {
      variant: {
        /** Dense working panels, such as the lineup's teams. */
        default: "bg-card shadow-xs",
        /**
         * A working surface beside another, such as the chart editor’s two sides. Inside a
         * `group/panes` marked `data-to-edge` it runs off the bottom of the page like a list.
         */
        pane: "bg-card min-h-0 flex-1 shadow-xs group-data-to-edge/panes:md:rounded-b-none",
        /** Picked up and following the pointer, such as a team being dragged. */
        lifted: "bg-muted/80 shadow-2xl",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

/**
 * A titled block of rows on a page, such as a lineup team. The panel
 * clips its own corners, so headers and rows inside never round themselves; rows sit inset
 * (`PanelRows`), so their hover and selection keep their own rounded corners.
 */
const Panel = ({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"section"> & VariantProps<typeof panelVariants>) =>
  useRender({
    defaultTagName: "section",
    props: mergeProps<"section">(
      {
        className: cn(panelVariants({ variant, className })),
      },
      props
    ),
    render,
    state: { slot: "panel", variant },
  });

/**
 * The panel's tinted top row: a title, or a trigger row that holds one. `tools` holds controls
 * for what is under it, and wraps when they don’t fit.
 */
const PanelHeader = ({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: "default" | "tools" }) => (
  <div
    data-slot="panel-header"
    className={cn(
      "bg-muted/40 flex min-h-12 items-center px-1.5",
      variant === "tools"
        ? "border-hairline shrink-0 flex-wrap gap-1 border-b py-1 pointer-coarse:min-h-13"
        : "gap-0.5 py-1.5",
      className
    )}
    {...props}
  />
);

const PanelTitle = ({
  className,
  children,
  ...props
}: React.ComponentProps<"h3">) => (
  <h3
    data-slot="panel-title"
    className={cn(
      "min-w-0 flex-1 truncate px-1.5 text-sm font-semibold tracking-tight",
      className
    )}
    {...props}
  >
    {children}
  </h3>
);

/** A panel's header for a page section: what it is, its one-line state, and a way in. */
const PanelHeading = ({
  icon,
  title,
  summary,
  action,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  summary?: React.ReactNode;
  action?: React.ReactNode;
}) => (
  // An action that would cover the title goes under it instead.
  <PanelHeader className="flex-wrap">
    <div className="flex min-w-min flex-1 items-center gap-2 pl-2">
      {icon === undefined ? null : (
        <span
          aria-hidden
          className="text-muted-foreground shrink-0 [&_svg]:size-4"
        >
          {icon}
        </span>
      )}
      {/* A summary that doesn’t fit beside the title moves under it, and wraps there. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {summary === undefined ? null : (
          <div className="text-muted-foreground min-w-0 text-sm tabular-nums">
            {summary}
          </div>
        )}
      </div>
    </div>
    {action}
  </PanelHeader>
);

/**
 * Cells side by side in a panel, divided by hairlines. Each cell draws its bottom and right line
 * and the panel clips the outer ones, so any number of cells and columns divides cleanly, also
 * when the last row isn't full.
 */
const PanelCells = ({ className, ...props }: React.ComponentProps<"ul">) => (
  <ul
    data-slot="panel-cells"
    className={cn(
      "*:border-hairline -mr-px -mb-px grid grid-cols-1 *:border-r *:border-b",
      className
    )}
    {...props}
  />
);

/** The panel's body under a hairline; each direct child is a group of rows, divided. */
const PanelBody = ({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) =>
  useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "border-hairline divide-hairline flex flex-col divide-y border-t",
          className
        ),
      },
      props
    ),
    render,
    state: { slot: "panel-body" },
  });

/** A padded block in a panel's body, for anything that isn't a row. */
const PanelSection = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    data-slot="panel-section"
    className={cn("min-w-0 px-3.5 py-3 text-sm", className)}
    {...props}
  />
);

/** Rows inset from the panel's edge, so a hovered or selected row shows its own corners. */
const PanelRows = ({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) =>
  useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "data-active:bg-status-info/10 flex min-w-0 flex-col px-1.5 py-1.5",
          className
        ),
      },
      props
    ),
    render,
    state: { slot: "panel-rows" },
  });

export {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeader,
  PanelHeading,
  PanelRows,
  PanelSection,
  PanelTitle,
};

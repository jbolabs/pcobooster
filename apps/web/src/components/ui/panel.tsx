import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { ChevronDown, ChevronRight } from "lucide-react";
import type * as React from "react";

import { Item } from "@/components/ui/item";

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
        /** A table wider or taller than the screen. `clip` keeps its headings able to stick. */
        grid: "bg-card w-fit overflow-clip shadow-xs",
        /** Picked up and following the pointer, such as a team or a plan item being dragged. */
        lifted: "bg-card shadow-2xl",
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

/** The title as the link or button that opens the panel's page, with the whole header to press. */
const PanelHeadingTrigger = ({
  render,
  children,
}: {
  render: React.ReactElement;
  children: React.ReactNode;
}) =>
  useRender({
    render,
    props: {
      className:
        "outline-none after:absolute after:inset-0 after:rounded-t-xl in-[[data-slot=panel-header]:only-child]:after:rounded-b-xl focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
      children,
    },
  });

/**
 * A panel's header for a page section: what it is, its one-line state, and a way in. `opens` is
 * the link or button that the whole header becomes; use `action` when it does something else.
 */
const PanelHeading = ({
  title,
  summary,
  action,
  opens,
}: {
  title: React.ReactNode;
  summary?: React.ReactNode;
  action?: React.ReactNode;
  opens?: React.ReactElement;
}) => (
  // An action that would cover the title goes under it instead.
  <PanelHeader
    className={cn(
      "flex-wrap",
      opens !== undefined && "hover:bg-muted active:bg-muted relative"
    )}
  >
    <div className="flex min-w-min flex-1 items-center gap-2 pl-2">
      {/* A summary that doesn’t fit beside the title moves under it, and wraps there. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
        <h2 className="text-sm font-semibold tracking-tight">
          {opens === undefined ? (
            title
          ) : (
            <PanelHeadingTrigger render={opens}>{title}</PanelHeadingTrigger>
          )}
        </h2>
        {summary === undefined ? null : (
          <div className="text-muted-foreground min-w-0 text-sm tabular-nums">
            {summary}
          </div>
        )}
      </div>
    </div>
    {action}
    {opens === undefined ? null : (
      <ChevronRight
        className="text-muted-foreground mr-2 size-4 shrink-0"
        aria-hidden
      />
    )}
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

/** The last row of a list cut short: shows the rest, or the few again. */
const PanelMore = ({
  total,
  expanded = false,
  noun,
  onToggle,
}: {
  total: number;
  expanded?: boolean;
  /** What is counted, when the panel's title doesn't say. */
  noun?: string;
  onToggle: () => void;
}) => (
  <Item
    size="flush"
    className="text-muted-foreground font-medium"
    render={
      <button type="button" aria-expanded={expanded} onClick={onToggle}>
        <span className="flex-1 text-left">
          {expanded
            ? "Show less"
            : ["Show all", total, noun].filter(Boolean).join(" ")}
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0", expanded && "rotate-180")}
        />
      </button>
    }
  />
);

export {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeader,
  PanelHeading,
  PanelMore,
  PanelRows,
  PanelSection,
  PanelTitle,
};

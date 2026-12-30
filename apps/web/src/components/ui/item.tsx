import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import * as React from "react";

import { Separator } from "@/components/ui/separator";

const ItemGroup = ({ className, ...props }: React.ComponentProps<"ul">) => (
  <ul
    data-slot="item-group"
    className={cn(
      "group/item-group flex w-full flex-col gap-4 has-data-[size=sm]:gap-2.5 has-data-[size=xs]:gap-2",
      className
    )}
    {...props}
  />
);

const itemListVariants = cva(
  "divide-hairline ring-foreground/5 dark:ring-foreground/10 flex flex-col divide-y overflow-hidden rounded-xl ring-1",
  {
    variants: {
      variant: {
        default: "bg-card shadow-xs",
        /** Rows people cannot act on right now, such as unavailable candidates. */
        dimmed: "bg-card/50",
        outline: "bg-background",
      },
      bleed: {
        /** Full width on phones: edge to edge past the page gutter, hairlines only. */
        phone: "max-sm:-mx-(--page-gutter) max-sm:rounded-none",
        none: "",
      },
    },
    defaultVariants: {
      variant: "default",
      bleed: "none",
    },
  }
);

/**
 * A list of flush rows with the edge of a `Panel`. Each row's fill
 * and focus ring are a rounded shape just inside the row (`row-fill`).
 */
const ItemList = ({
  className,
  variant = "default",
  bleed = "none",
  render,
  ...props
}: useRender.ComponentProps<"div"> & VariantProps<typeof itemListVariants>) =>
  useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(itemListVariants({ variant, bleed, className })),
      },
      props
    ),
    render,
    state: { slot: "item-list", variant, bleed },
  });

const ItemSeparator = ({
  className,
  inset = true,
  ...props
}: React.ComponentProps<typeof Separator> & {
  inset?: boolean;
}) => (
  <Separator
    data-slot="item-separator"
    orientation="horizontal"
    className={cn("my-2", inset && "mx-3 data-horizontal:w-auto", className)}
    {...props}
  />
);

const itemVariants = cva(
  "group/item row-fill before:ring-ring/50 focus-visible:border-ring focus-visible:ring-ring/50 [a]:hover:before:bg-muted [a]:active:before:bg-muted [button]:hover:before:bg-muted/60 [button]:active:before:bg-muted relative flex w-full flex-wrap items-center rounded-2xl border text-sm outline-none not-in-data-[slot=item-list]:before:-inset-px not-in-data-[slot=item-list]:before:rounded-[inherit] focus-visible:ring-[3px] in-data-[slot=item-list]:rounded-none in-data-[slot=item-list]:focus-visible:border-transparent in-data-[slot=item-list]:focus-visible:ring-0 in-data-[slot=item-list]:focus-visible:before:ring-2 [a]:select-none [button]:flex-nowrap [button]:text-left [button]:disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "border-transparent",
        /** Rows inside a container that paints the hover and focus ring for the whole row. */
        plain:
          "border-transparent before:hidden focus-visible:border-transparent focus-visible:ring-0",
        outline: "border-border dark:border-input dark:bg-card",
        muted:
          "bg-muted/50 dark:border-hairline dark:bg-secondary border-transparent",
        /** The row that's shown or chosen in a list of options, such as the current arrangement. */
        selected:
          "before:bg-muted [a]:hover:before:bg-muted [button]:hover:before:bg-muted border-transparent font-medium",
      },
      size: {
        default: "gap-3.5 px-4 py-3.5",
        sm: "gap-3.5 px-3.5 py-3 pointer-coarse:min-h-11",
        xs: "gap-2.5 px-3 py-2.5 in-data-[slot=dropdown-menu-content]:p-0 pointer-coarse:min-h-11",
        /** Dense rows inside cards, such as lineup positions and people. */
        row: "min-h-10 gap-2 rounded-lg px-1.75 py-1 pointer-coarse:min-h-11",
        /** Rows that run edge to edge in a panel. Their fill and focus ring sit just inside. */
        flush:
          "min-h-11 gap-3 rounded-none border-0 px-3.5 py-2 not-in-data-[slot=item-list]:before:inset-1 not-in-data-[slot=item-list]:before:rounded-lg focus-visible:ring-0 focus-visible:before:ring-2",
        /** A compact pill control inside a row, such as a candidate's fit score. Keeps its pill shape in lists. */
        pill: "min-h-10 gap-1 rounded-4xl px-1.5 py-1 in-data-[slot=item-list]:rounded-4xl pointer-coarse:min-h-11",
      },
    },
    compoundVariants: [
      {
        variant: "muted",
        size: "flush",
        className:
          "before:bg-muted/50 dark:before:bg-secondary bg-transparent dark:bg-transparent",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Item = ({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: useRender.ComponentProps<"div"> & VariantProps<typeof itemVariants>) =>
  useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(itemVariants({ variant, size, className })),
      },
      props
    ),
    render,
    state: {
      slot: "item",
      variant,
      size,
    },
  });

const itemMediaVariants = cva(
  "flex shrink-0 items-center justify-center gap-2 group-has-data-[slot=item-description]/item:translate-y-0.5 group-has-data-[slot=item-description]/item:self-start [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        icon: "[&_svg:not([class*='size-'])]:size-4",
        image:
          "size-10 overflow-hidden rounded-xl group-data-[size=sm]/item:size-8 group-data-[size=xs]/item:size-6 group-data-[size=xs]/item:rounded-lg [&_img]:size-full [&_img]:object-cover",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const ItemMedia = ({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) => (
  <div
    data-slot="item-media"
    data-variant={variant}
    className={cn(itemMediaVariants({ variant, className }))}
    {...props}
  />
);

const ItemContent = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    data-slot="item-content"
    className={cn(
      "flex flex-1 flex-col gap-1 group-data-[size=xs]/item:gap-0.5 [&+[data-slot=item-content]]:flex-none",
      className
    )}
    {...props}
  />
);

const ItemTitle = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    data-slot="item-title"
    className={cn(
      "line-clamp-1 flex w-fit max-w-full items-center gap-2 text-sm leading-snug font-medium underline-offset-4",
      className
    )}
    {...props}
  />
);

const ItemDescription = ({
  className,
  ...props
}: React.ComponentProps<"p">) => (
  <p
    data-slot="item-description"
    className={cn(
      "text-muted-foreground [&>a]:hover:text-primary line-clamp-2 text-left text-sm font-normal [&>a]:underline [&>a]:underline-offset-4",
      className
    )}
    {...props}
  />
);

const ItemActions = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    data-slot="item-actions"
    className={cn("flex items-center gap-2", className)}
    {...props}
  />
);

const ItemHeader = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    data-slot="item-header"
    className={cn(
      "flex basis-full items-center justify-between gap-2",
      className
    )}
    {...props}
  />
);

const ItemFooter = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    data-slot="item-footer"
    className={cn(
      "flex basis-full items-center justify-between gap-2",
      className
    )}
    {...props}
  />
);

export {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemList,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
};

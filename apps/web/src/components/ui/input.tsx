import { Input as InputPrimitive } from "@base-ui/react/input";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";

const inputVariants = cva("", {
  variants: {
    variant: {
      default: "bg-input/50",
      /** A field in a table row: plain text until it's pointed at or focused. */
      quiet:
        "hover:bg-input/50 focus-visible:bg-input/50 pointer-coarse:bg-muted/50 bg-transparent px-1.75 pointer-coarse:px-3",
    },
  },
  defaultVariants: { variant: "default" },
});

const Input = ({
  className,
  type,
  variant,
  ...props
}: React.ComponentProps<"input"> & VariantProps<typeof inputVariants>) => (
  <InputPrimitive
    type={type}
    data-slot="input"
    className={cn(
      "file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 h-9 w-full min-w-0 rounded-3xl border border-transparent px-3 py-1 text-base text-ellipsis transition-[color,box-shadow,background-color] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:ring-3 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 pointer-coarse:h-11 md:pointer-fine:text-sm",
      inputVariants({ variant }),
      className
    )}
    {...props}
  />
);

export { Input };

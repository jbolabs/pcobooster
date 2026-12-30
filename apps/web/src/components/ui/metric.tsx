import { ChevronDown } from "@pcobooster/ui/icons";
import { cn } from "cn";
import type { ComponentProps } from "react";

/** One number in a `PanelCells` row: its label, its value and what stands behind it. */
export const Metric = ({
  label,
  value,
  details,
}: {
  label: string;
  value: string;
  details?: readonly string[];
}) => (
  <li className="min-w-0 px-3.5 py-3">
    <p className="text-muted-foreground text-xs text-pretty">{label}</p>
    <p className="type-figure mt-0.5">{value}</p>
    {details?.map((detail) => (
      <p
        key={detail}
        className="text-muted-foreground mt-0.5 text-xs text-pretty"
      >
        {detail}
      </p>
    ))}
  </li>
);

/** A `Metric` someone can change: the trigger of the field or menu that does it. */
export const MetricButton = ({
  label,
  value,
  unset = false,
  ...props
}: Omit<ComponentProps<"button">, "children" | "className" | "value"> & {
  label: string;
  value: string;
  /** Whether `value` only invites setting one. */
  unset?: boolean;
}) => (
  <button
    type="button"
    {...props}
    className="row-fill can-hover:hover:before:bg-muted/60 active:before:bg-muted aria-expanded:before:bg-muted/60 before:ring-ring/50 relative flex min-w-0 flex-1 items-start justify-between gap-2 px-3.5 py-3 text-left outline-hidden focus-visible:before:ring-2"
  >
    <span className="min-w-0">
      <span className="text-muted-foreground block text-xs">{label}</span>
      <span
        className={cn(
          "type-figure mt-0.5 block",
          unset && "text-muted-foreground"
        )}
      >
        {value}
      </span>
    </span>
    <ChevronDown
      className="text-muted-foreground mt-3.25 size-4 shrink-0"
      aria-hidden
    />
  </button>
);

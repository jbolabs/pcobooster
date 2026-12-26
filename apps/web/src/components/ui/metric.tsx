import { cn } from "cn";
import { ChevronDown } from "lucide-react";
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
    <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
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
    className="can-hover:hover:bg-muted/60 active:bg-muted aria-expanded:bg-muted/60 focus-visible:ring-ring/50 flex min-w-0 flex-1 items-start justify-between gap-2 px-3.5 py-3 text-left outline-hidden focus-visible:ring-3 focus-visible:ring-inset"
  >
    <span className="min-w-0">
      <span className="text-muted-foreground block text-xs">{label}</span>
      <span
        className={cn(
          "mt-0.5 block text-base font-semibold tabular-nums",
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

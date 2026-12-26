import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import type { ComponentProps, CSSProperties } from "react";

export type MeterTone = "positive" | "attention" | "negative" | "neutral";

const meterToneClassName: Record<MeterTone, string> = {
  positive: "bg-status-confirmed-bright",
  attention: "bg-status-scheduled-bright",
  negative: "bg-status-declined-bright",
  neutral: "bg-primary/70",
};

type MeterStyle = CSSProperties & { "--meter-fill": string };

const toPercent = (fraction: number) =>
  `${Math.min(1, Math.max(0, fraction)) * 100}%`;

/** A thin bar for a 0 to 1 share. */
export const Meter = ({
  value,
  tone = "neutral",
  className,
}: {
  value: number;
  tone?: MeterTone;
  className?: string;
}) => {
  const style: MeterStyle = {
    "--meter-fill": toPercent(value),
  };
  return (
    <span
      aria-hidden
      className={cn("bg-muted block h-1.5 rounded-full", className)}
      style={style}
    >
      <span
        className={cn(
          "block h-full w-(--meter-fill) rounded-full",
          meterToneClassName[tone]
        )}
      />
    </span>
  );
};

/** One number in a `PanelCells` row: its label, value, and share of a whole. */
export const Metric = ({
  label,
  value,
  meter,
  tone,
}: {
  label: string;
  value: string;
  /** A 0 to 1 share drawn under the value. */
  meter?: number;
  tone?: MeterTone;
}) => (
  <li className="min-w-0 px-3.5 py-3">
    <p className="text-muted-foreground text-xs text-pretty">{label}</p>
    <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
    {meter === undefined ? null : (
      <Meter value={meter} tone={tone} className="mt-2" />
    )}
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
    className="can-hover:hover:bg-muted/60 active:bg-muted aria-expanded:bg-muted/60 focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-3 text-left outline-hidden focus-visible:ring-3 focus-visible:ring-inset"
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
      className="text-muted-foreground size-4 shrink-0"
      aria-hidden
    />
  </button>
);

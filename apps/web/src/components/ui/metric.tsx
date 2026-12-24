import { cn } from "cn";
import type { CSSProperties } from "react";

export type MeterTone = "positive" | "attention" | "negative" | "neutral";

const meterToneClassName: Record<MeterTone, string> = {
  positive: "bg-status-confirmed-bright",
  attention: "bg-status-scheduled-bright",
  negative: "bg-status-declined-bright",
  neutral: "bg-primary/70",
};

type MeterStyle = CSSProperties & {
  "--meter-fill": string;
  "--meter-marker": string;
};

const toPercent = (fraction: number) =>
  `${Math.min(1, Math.max(0, fraction)) * 100}%`;

/** A thin bar for a 0 to 1 share, with an optional tick at a reference point. */
export const Meter = ({
  value,
  tone = "neutral",
  marker,
  className,
}: {
  value: number;
  tone?: MeterTone;
  /** A 0 to 1 reference point, such as someone's usual gap. */
  marker?: number | null;
  className?: string;
}) => {
  const style: MeterStyle = {
    "--meter-fill": toPercent(value),
    "--meter-marker": toPercent(marker ?? 0),
  };
  return (
    <span
      aria-hidden
      className={cn("bg-muted relative block h-1.5 rounded-full", className)}
      style={style}
    >
      <span
        className={cn(
          "block h-full w-(--meter-fill) rounded-full",
          meterToneClassName[tone]
        )}
      />
      {marker === null || marker === undefined ? null : (
        <span className="bg-foreground/50 absolute -top-0.5 left-(--meter-marker) h-2.5 w-px" />
      )}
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

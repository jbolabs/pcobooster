import type { WeekCounts } from "@pcobooster/planning-center-models/weeks-grid";

/** "3 open · 2 pending", with only the parts there are. */
export const WeekCountsLine = ({
  counts: { open, pending },
  soon,
}: {
  counts: WeekCounts;
  /** Close enough that an open spot should stand out. */
  soon: boolean;
}) => (
  <>
    {open > 0 ? (
      <span className={soon ? "text-status-declined" : undefined}>
        {open} open
      </span>
    ) : null}
    {open > 0 && pending > 0 ? " · " : null}
    {pending > 0 ? `${pending} pending` : null}
  </>
);

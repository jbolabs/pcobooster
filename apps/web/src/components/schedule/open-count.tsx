import { openSlotCount } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";

/** "3 open", in red only once the service is close. */
export const OpenCount = ({
  count,
  soon,
}: {
  count: number;
  soon: boolean;
}) => (
  <span className={soon ? "text-status-declined" : undefined}>
    {count} open
  </span>
);

/** "1 open · 2 usually left open", counted as the list of positions counts them. */
export const PositionOpenCount = ({
  position,
  soon,
}: {
  position: TeamPosition | null;
  soon: boolean;
}) => {
  const open = position === null ? 0 : openSlotCount(position);
  const usuallyOpen = position?.usuallyOpenCount ?? 0;
  return (
    <>
      {open === 0 ? null : <OpenCount count={open} soon={soon} />}
      {open > 0 && usuallyOpen > 0 ? " · " : null}
      {usuallyOpen === 0 ? null : `${usuallyOpen} usually left open`}
    </>
  );
};

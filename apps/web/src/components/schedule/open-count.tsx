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

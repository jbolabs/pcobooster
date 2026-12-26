/** One number in a `PanelCells` row: its label and value. */
export const Metric = ({ label, value }: { label: string; value: string }) => (
  <li className="min-w-0 px-3.5 py-3">
    <p className="text-muted-foreground text-xs text-pretty">{label}</p>
    <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
  </li>
);

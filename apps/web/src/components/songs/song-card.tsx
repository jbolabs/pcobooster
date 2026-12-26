import { ExternalLink } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Panel, PanelBody, PanelHeading } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";

/** One of the page's cards (Files, Schedule, a note), titled as a person's are. */
export const SectionCard = ({
  label,
  icon: Icon,
  summary,
  action,
  children,
}: {
  label: string;
  icon: LucideIcon;
  summary?: string;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <Panel aria-label={label}>
    <PanelHeading
      icon={<Icon />}
      title={label}
      summary={summary}
      action={action}
    />
    <PanelBody>{children}</PanelBody>
  </Panel>
);

const ROW_SKELETONS = ["first", "second", "third"];

export const RowsSkeleton = ({ label }: { label: string }) => (
  <output
    className="flex flex-col gap-3 px-3.5 py-3.5"
    aria-busy
    aria-label={label}
  >
    {ROW_SKELETONS.map((row) => (
      <Skeleton key={row} variant="text" className="h-3.5 w-48 max-w-full" />
    ))}
  </output>
);

/** Edge-to-edge rows under a quiet label, capped with "Show all N". */
export const RowGroup = <Row,>({
  label,
  accessibleLabel = label,
  rows,
  previewRows,
  rowKey,
  renderRow,
}: {
  label: string;
  accessibleLabel?: string;
  rows: readonly Row[];
  previewRows: number;
  rowKey: (row: Row) => string;
  renderRow: (row: Row) => ReactNode;
}) => {
  const [showAll, setShowAll] = useState(false);
  // "Show all" takes a row itself, so it only appears when it hides two or more.
  const capped = rows.length > previewRows + 1;
  const shown = capped && !showAll ? rows.slice(0, previewRows) : rows;
  return (
    <section aria-label={accessibleLabel} className="flex min-w-0 flex-col">
      <h3 className="text-muted-foreground px-3.5 pt-3 pb-1 text-xs tabular-nums">
        {label}
      </h3>
      <div className="flex min-w-0 flex-col items-start">
        <ul className="divide-border/60 flex w-full min-w-0 flex-col divide-y">
          {shown.map((row) => (
            <li key={rowKey(row)}>{renderRow(row)}</li>
          ))}
        </ul>
        {capped ? (
          <div className="border-border/60 w-full border-t px-1.5 py-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setShowAll((current) => !current);
              }}
            >
              {showAll ? "Show less" : `Show all ${rows.length}`}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
};

export const PlanningCenterLink = ({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
  >
    {children}
    <ExternalLink className="size-3" aria-hidden />
  </a>
);

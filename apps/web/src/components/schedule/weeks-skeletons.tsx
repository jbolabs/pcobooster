import { PageShell } from "@/components/page-shell";
import { Panel, PanelBody } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";

/** The grid's column widths, shared so the loading grid lines up with the loaded one. */
export const positionColumnWidth = "w-28 min-w-28 md:w-44 md:min-w-44";
export const weekColumnWidth =
  "w-44 max-w-44 min-w-44 md:w-52 md:max-w-52 md:min-w-52";

export const positionColumnClassName = `${positionColumnWidth} sticky left-0 z-10 px-3.5 text-left align-top`;
export const weekColumnClassName = `${weekColumnWidth} px-1 align-top`;

export const CellSkeleton = () => (
  <span className="flex min-h-10 items-center gap-2 px-1.5">
    <Skeleton variant="round" className="size-6 shrink-0" />
    <Skeleton variant="text" className="h-3.5 w-24" />
  </span>
);

/** A cell of a week whose positions aren't here: on their way, or not coming. */
export const MissingWeekCell = ({ failed }: { failed: boolean }) =>
  failed ? (
    <span className="text-muted-foreground flex min-h-10 items-center px-1.5 text-sm">
      <span aria-hidden className="bg-muted-foreground h-px w-2" />
      <span className="sr-only">Didn’t load</span>
    </span>
  ) : (
    <CellSkeleton />
  );

const skeletonWeeks = ["first", "second", "third"];
const skeletonRows = ["a", "b", "c", "d", "e", "f", "g", "h"];

export const WeeksGridSkeleton = () => (
  <Panel aria-busy aria-label="Loading weeks">
    <div className="flex py-2">
      <span className={positionColumnWidth} />
      {skeletonWeeks.map((week) => (
        <div
          key={week}
          className={`${weekColumnWidth} flex flex-col gap-1.5 px-2.5 pt-1`}
        >
          <Skeleton variant="text" className="h-3.5 w-20" />
          <Skeleton variant="text" className="h-3 w-32" />
          <Skeleton variant="text" className="h-3 w-24" />
        </div>
      ))}
    </div>
    <PanelBody>
      {skeletonRows.map((row) => (
        <div key={row} className="flex py-1">
          <div className={`${positionColumnWidth} px-3.5 pt-3`}>
            <Skeleton variant="text" className="h-3.5 w-20" />
          </div>
          {skeletonWeeks.map((week) => (
            <div key={week} className={`${weekColumnWidth} px-1`}>
              <CellSkeleton />
            </div>
          ))}
        </div>
      ))}
    </PanelBody>
  </Panel>
);

export const WeeksPageSkeleton = () => (
  <PageShell label="Loading weeks" busy>
    <Skeleton
      variant="round"
      className="h-9 w-48 shrink-0 pointer-coarse:h-11"
    />
    <WeeksGridSkeleton />
  </PageShell>
);

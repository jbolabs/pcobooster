import { PageShell } from "@/components/page-shell";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeader,
  PanelSection,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";

const metricKeys = ["tiredness", "served", "scheduled", "declined"];

export const DetailRowsSkeleton = ({ rows }: { rows: number }) => (
  <div className="flex flex-col gap-2">
    {Array.from({ length: rows }, (_, index) => (
      <Skeleton key={index} variant="control" className="h-9" />
    ))}
  </div>
);

export const PersonDetailBodySkeleton = () => (
  <output
    className="grid grid-cols-1 items-start gap-3 @5xl:grid-cols-[minmax(0,1fr)_20rem]"
    aria-busy
    aria-label="Loading person"
  >
    <section className="flex min-w-0 flex-col gap-3">
      <Panel>
        <PanelCells className="grid-cols-2 @3xl:grid-cols-4">
          {metricKeys.map((key) => (
            <li key={key} className="px-3.5 py-3">
              <Skeleton variant="text" className="h-3 w-20" />
              <Skeleton variant="text" className="mt-2 h-4 w-6" />
              <Skeleton variant="text" className="mt-2 h-3 w-24" />
            </li>
          ))}
        </PanelCells>
      </Panel>
      <Panel>
        <PanelHeader>
          <div className="pl-2">
            <Skeleton variant="text" className="h-4 w-36" />
          </div>
        </PanelHeader>
        <PanelBody>
          <PanelSection>
            <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-[15rem_minmax(0,1fr)]">
              <div className="grid grid-cols-7 gap-0.5">
                {Array.from({ length: 35 }, (_, index) => (
                  <Skeleton
                    key={index}
                    variant="control"
                    className="aspect-square min-h-7 w-full"
                  />
                ))}
              </div>
              <DetailRowsSkeleton rows={4} />
            </div>
          </PanelSection>
        </PanelBody>
      </Panel>
    </section>
    <aside className="flex flex-col gap-3">
      {["blockouts", "positions"].map((key) => (
        <Panel key={key}>
          <PanelHeader>
            <div className="pl-2">
              <Skeleton variant="text" className="h-4 w-24" />
            </div>
          </PanelHeader>
          <PanelBody>
            <PanelSection>
              <DetailRowsSkeleton rows={2} />
            </PanelSection>
          </PanelBody>
        </Panel>
      ))}
    </aside>
  </output>
);

export const PersonHeaderSkeleton = () => (
  <div className="flex min-w-0 items-center gap-3">
    <Skeleton variant="round" className="size-6 shrink-0" />
    <div className="flex min-w-0 flex-col gap-2">
      <Skeleton variant="control" className="h-6 w-44 md:h-7" />
      <Skeleton variant="text" className="h-3.5 w-64 max-w-full" />
    </div>
  </div>
);

export const PersonDetailPageSkeleton = () => (
  <PageShell label="Loading person" busy>
    <header className="flex shrink-0 items-center justify-between gap-3">
      <PersonHeaderSkeleton />
      <Skeleton variant="control" className="size-8 shrink-0" />
    </header>
    <PersonDetailBodySkeleton />
  </PageShell>
);

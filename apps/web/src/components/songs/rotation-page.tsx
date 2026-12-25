import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { RotationRow } from "@pcobooster/planning-center-models/song-rotation";
import { Link } from "@tanstack/react-router";

import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { PageScrollArea } from "@/components/page-shell";
import { ServiceTypeSongsPage } from "@/components/songs/service-type-songs-page";
import { SongLink } from "@/components/songs/song-link";
import {
  rotationDateWidth,
  RotationSkeleton,
  rotationSongWidth,
} from "@/components/songs/songs-skeletons";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useKeptState } from "@/hooks/use-kept-state";
import { useSongRotation } from "@/hooks/use-song-rotation";
import type { SongRotation } from "@/hooks/use-song-rotation";
import { cn } from "@/lib/utils";

const cellClassName =
  "border-border/60 group-hover/row:bg-muted h-11 border-t text-sm";
const dateClassName = `${rotationDateWidth} px-2 text-left max-md:hidden`;
/** Sticks beside the song's name, `rotationSongWidth` in. */
const playedClassName = `${rotationDateWidth} bg-card z-10 px-2.5 text-right md:sticky md:left-56`;
/** Stays in view while its services scroll under the pinned columns. */
const groupLabelClassName = "sticky left-74 inline-block whitespace-nowrap";
/** The first service already held, set off from the ones ahead. */
const todayLineClassName = "border-l border-l-border";

/** The phone's row has no dates across, so it says the nearest one under the title. */
const nearestDate = (
  { lastPlayed, nextPlanned }: RotationRow,
  timeZone: string
): string =>
  [
    { label: "Last", date: lastPlayed },
    { label: "Next", date: nextPlanned },
  ]
    .flatMap(({ label, date }) =>
      date === null
        ? []
        : [`${label} ${formatCalendarDateLabel(date, timeZone, "monthDay")}`]
    )
    .join(" · ");

const KeyCell = ({ keys }: { keys: readonly string[] }) =>
  keys.length === 0 ? (
    <span className="text-muted-foreground text-xs">No key</span>
  ) : (
    <span className="font-medium">{keys.join(", ")}</span>
  );

const EarlierButton = ({
  isReading,
  onShow,
}: {
  isReading: boolean;
  onShow: () => void;
}) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    disabled={isReading}
    onClick={onShow}
  >
    {isReading ? "Loading…" : "Show earlier"}
  </Button>
);

const RotationTable = ({
  serviceTypeId,
  rotation: { services, upcomingCount, rows },
  timeZone,
  isReading,
  onShowEarlier,
}: {
  serviceTypeId: string;
  rotation: SongRotation;
  timeZone: string;
  isReading: boolean;
  onShowEarlier: () => void;
}) => {
  const pastCount = services.length - upcomingCount;
  const earliest = services.slice(upcomingCount).at(-1);
  const since =
    earliest === undefined
      ? null
      : formatCalendarDateLabel(earliest.sortDate, timeZone, "monthDay");
  const lineAt = (index: number) =>
    index === upcomingCount && upcomingCount > 0 && todayLineClassName;
  return (
    // `clip` rounds the corners without a scroll box, so the headings still stick.
    <div className="bg-card border-border/60 overflow-clip rounded-xl border md:w-fit md:min-w-full">
      <table className="w-full border-separate border-spacing-0 tabular-nums">
        <thead className="bg-card text-muted-foreground z-20 text-xs md:sticky md:top-0">
          <tr>
            <th
              rowSpan={2}
              scope="col"
              className={`${rotationSongWidth} bg-card left-0 z-10 px-3.5 pb-3 text-left align-bottom font-medium max-md:pt-3 md:sticky`}
            >
              <span className={cn(since !== null && "max-md:hidden")}>
                Song
              </span>
              {since === null ? null : (
                <span className="md:hidden">Since {since}</span>
              )}
            </th>
            <th
              rowSpan={2}
              scope="col"
              className={`${playedClassName} pb-3 align-bottom font-medium whitespace-nowrap max-md:px-3.5`}
            >
              Played
            </th>
            {upcomingCount === 0 ? null : (
              <th
                colSpan={upcomingCount}
                scope="colgroup"
                className="px-2 pt-3 text-left font-medium max-md:hidden"
              >
                <span className={groupLabelClassName}>Coming up</span>
              </th>
            )}
            <th
              colSpan={pastCount + 1}
              scope="colgroup"
              className={cn(
                "px-2 pt-3 text-left font-medium max-md:hidden",
                lineAt(upcomingCount)
              )}
            >
              <span className={groupLabelClassName}>Past services</span>
            </th>
          </tr>
          <tr className="max-md:hidden">
            {services.map(({ id, sortDate }, index) => (
              <th
                key={id}
                scope="col"
                className={cn(dateClassName, "pb-1", lineAt(index))}
              >
                <Link
                  to="/services/$serviceTypeId/plans/$planId/$view"
                  params={{ serviceTypeId, planId: id, view: "plan" }}
                  className="text-foreground inline-block py-1.5 text-sm font-medium whitespace-nowrap underline-offset-4 hover:underline"
                >
                  {formatCalendarDateLabel(sortDate, timeZone, "monthDay")}
                </Link>
              </th>
            ))}
            <td
              className={cn(
                // Takes the room left over, so the dates stay as close as their keys.
                "w-full pb-1 text-left whitespace-nowrap",
                lineAt(services.length)
              )}
            >
              <EarlierButton isReading={isReading} onShow={onShowEarlier} />
            </td>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.songId} className="group/row">
              <th
                scope="row"
                className={cn(
                  cellClassName,
                  rotationSongWidth,
                  "bg-card relative left-0 z-10 px-3.5 py-2 text-left font-normal max-md:w-full max-md:max-w-0 md:sticky"
                )}
              >
                <span className="block truncate">
                  <SongLink
                    songId={row.songId}
                    arrangementId={row.arrangementId}
                    wholeRow
                  >
                    {row.title}
                  </SongLink>
                </span>
                <span className="text-muted-foreground block truncate text-xs md:hidden">
                  {nearestDate(row, timeZone)}
                </span>
              </th>
              <td
                className={cn(cellClassName, playedClassName, "max-md:px-3.5")}
              >
                {row.playedCount}
              </td>
              {services.map(({ id }, index) => {
                const keys = row.cells[index] ?? null;
                return (
                  <td
                    key={id}
                    // The last one runs on under "Show earlier".
                    colSpan={index === services.length - 1 ? 2 : 1}
                    className={cn(cellClassName, dateClassName, lineAt(index))}
                  >
                    {keys === null ? null : <KeyCell keys={keys} />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const ServiceTypeRotation = ({ serviceTypeId }: { serviceTypeId: string }) => {
  const [pages, setPages] = useKeptState("songs.rotation", () => 1);
  const { rotation, timeZone, isReading, error, isRetrying, retry } =
    useSongRotation(serviceTypeId, pages);
  const showEarlier = () => {
    setPages((current) => current + 1);
  };

  if (rotation === null || (rotation.rows.length === 0 && isReading)) {
    return <RotationSkeleton />;
  }
  if (rotation.services.length === 0 && error !== null) {
    return (
      <LoadErrorPage
        title="Couldn’t load services"
        error={error}
        retrying={isRetrying}
        onRetry={retry}
      />
    );
  }
  return (
    <>
      {error === null ? null : (
        <LoadErrorAlert
          title="Couldn’t load every service"
          error={error}
          retrying={isRetrying}
          onRetry={retry}
        />
      )}
      <PageScrollArea axis="both">
        <div className="pt-1">
          {rotation.rows.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No songs in recent services</EmptyTitle>
              </EmptyHeader>
              <EarlierButton isReading={isReading} onShow={showEarlier} />
            </Empty>
          ) : (
            <>
              <RotationTable
                serviceTypeId={serviceTypeId}
                rotation={rotation}
                timeZone={timeZone}
                isReading={isReading}
                onShowEarlier={showEarlier}
              />
              <div className="flex justify-center pt-3 md:hidden">
                <EarlierButton isReading={isReading} onShow={showEarlier} />
              </div>
            </>
          )}
        </div>
      </PageScrollArea>
    </>
  );
};

/** Every song played lately against the services it was in, the most played first. */
export const RotationPage = ({ type }: { type: string | undefined }) => (
  <ServiceTypeSongsPage
    view="rotation"
    type={type}
    layout="fill"
    skeleton={<RotationSkeleton />}
  >
    {(serviceTypeId) => (
      <ServiceTypeRotation key={serviceTypeId} serviceTypeId={serviceTypeId} />
    )}
  </ServiceTypeSongsPage>
);

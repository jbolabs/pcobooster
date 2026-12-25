import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { PageShell } from "@/components/page-shell";
import { SongLink } from "@/components/songs/song-link";
import { SongsHeader } from "@/components/songs/songs-header";
import {
  RecentSetsSkeleton,
  SetSongsSkeleton,
} from "@/components/songs/songs-skeletons";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
} from "@/components/ui/panel";
import { usePlanItems } from "@/hooks/use-plan-items";
import { useRecentSets } from "@/hooks/use-recent-sets";
import { useServiceTypes } from "@/hooks/use-service-types";
import { cn } from "@/lib/utils";

/** The song under the pointer, so every set that has it can show where. */
interface PointedSong {
  readonly songId: string | null;
  readonly point: (songId: string | null) => void;
}

const SetSongs = ({
  songs,
  pointed,
}: {
  songs: readonly PlanItem[];
  pointed: PointedSong;
}) => (
  <ol className="flex flex-col">
    {songs.map((item) => (
      <li
        key={item.id}
        className={cn(
          "relative -mx-2 flex items-baseline justify-between gap-3 rounded-md px-2 py-1 text-sm",
          item.song !== null && item.song.id === pointed.songId && "bg-muted"
        )}
        onPointerEnter={() => {
          pointed.point(item.song?.id ?? null);
        }}
        onPointerLeave={() => {
          pointed.point(null);
        }}
      >
        <span className="min-w-0 truncate">
          {item.song === null ? (
            item.title
          ) : (
            <SongLink
              songId={item.song.id}
              arrangementId={item.arrangement?.id ?? null}
              wholeRow
            >
              {item.title}
            </SongLink>
          )}
        </span>
        <span className="shrink-0 text-sm font-medium tabular-nums">
          {keyLabelOf(item.key)}
        </span>
      </li>
    ))}
  </ol>
);

const SetBody = ({
  serviceTypeId,
  planId,
  pointed,
}: {
  serviceTypeId: string;
  planId: string;
  pointed: PointedSong;
}) => {
  const { data, isError, isFetching, refetch } = usePlanItems(
    serviceTypeId,
    planId
  );
  if (data === undefined && isError) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        Couldn&apos;t load these songs.
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isFetching}
          onClick={() => {
            void refetch();
          }}
        >
          Try again
        </Button>
      </p>
    );
  }
  if (data === undefined) {
    return <SetSongsSkeleton />;
  }
  const songs = data.filter((item) => item.itemType === "song");
  return songs.length === 0 ? (
    <p className="text-muted-foreground text-sm">No songs yet</p>
  ) : (
    <SetSongs songs={songs} pointed={pointed} />
  );
};

const SetsSection = ({
  title,
  serviceTypeId,
  plans,
  timeZone,
  pointed,
}: {
  title: string;
  serviceTypeId: string;
  plans: readonly DatedPlan[];
  timeZone: string;
  pointed: PointedSong;
}) =>
  plans.length === 0 ? null : (
    <Panel>
      <PanelHeading title={title} />
      <PanelBody>
        <PanelCells className="@xl:grid-cols-2 @4xl:grid-cols-3">
          {plans.map((plan) => (
            <li key={plan.id} className="flex min-w-0 flex-col gap-1.5 p-3.5">
              <h3 className="text-sm font-medium">
                <Link
                  to="/services/$serviceTypeId/plans/$planId/$view"
                  params={{ serviceTypeId, planId: plan.id, view: "plan" }}
                  className="-my-1.5 inline-block py-1.5 underline-offset-4 hover:underline"
                >
                  {formatCalendarDateLabel(
                    plan.sortDate,
                    timeZone,
                    "weekdayMonthDay"
                  )}
                </Link>
              </h3>
              <SetBody
                serviceTypeId={serviceTypeId}
                planId={plan.id}
                pointed={pointed}
              />
            </li>
          ))}
        </PanelCells>
      </PanelBody>
    </Panel>
  );

/** One service type's sets, or the one thing to say when there are none to show. */
const ServiceTypeSets = ({ serviceTypeId }: { serviceTypeId: string }) => {
  const [pastWindows, setPastWindows] = useState(1);
  const [pointedSongId, setPointedSongId] = useState<string | null>(null);
  const pointed = { songId: pointedSongId, point: setPointedSongId };
  const { upcoming, past, isPending, isFetching, error, retry, timeZone } =
    useRecentSets(serviceTypeId, pastWindows);

  if (upcoming.length === 0 && past.length === 0) {
    if (error !== null) {
      return (
        <LoadErrorPage
          title="Couldn’t load sets"
          error={error}
          retrying={isFetching}
          onRetry={retry}
        />
      );
    }
    if (isPending) {
      return <RecentSetsSkeleton />;
    }
  }
  return (
    <>
      <SetsSection
        title="Coming up"
        serviceTypeId={serviceTypeId}
        plans={upcoming}
        timeZone={timeZone}
        pointed={pointed}
      />
      <SetsSection
        title="Played"
        serviceTypeId={serviceTypeId}
        plans={past}
        timeZone={timeZone}
        pointed={pointed}
      />
      {error === null ? null : (
        <LoadErrorAlert
          title="Couldn’t load every set"
          error={error}
          retrying={isFetching}
          onRetry={retry}
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-center"
        disabled={isPending}
        onClick={() => {
          setPastWindows((current) => current + 1);
        }}
      >
        {isPending ? "Loading sets…" : "Show earlier sets"}
      </Button>
    </>
  );
};

/** The sets coming up and the ones just played, side by side, to plan the next one against. */
export const RecentSetsPage = ({ type }: { type: string | undefined }) => {
  const navigate = useNavigate({ from: "/songs/" });
  const {
    data: serviceTypes = [],
    error,
    isPending,
    isFetching,
    refetch,
  } = useServiceTypes();
  const serviceTypeId =
    serviceTypes.find(({ id }) => id === type)?.id ??
    serviceTypes[0]?.id ??
    null;

  return (
    <PageShell>
      <SongsHeader view="sets">
        {serviceTypes.length < 2 ? null : (
          <NativeSelect
            aria-label="Service type"
            className="min-w-36 max-md:flex-1"
            value={serviceTypeId ?? ""}
            onChange={(event) => {
              void navigate({
                search: { view: "sets", type: event.target.value },
                replace: true,
              });
            }}
          >
            {serviceTypes.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </SongsHeader>
      {isPending ? <RecentSetsSkeleton /> : null}
      {serviceTypeId === null && error !== null ? (
        <LoadErrorPage
          title="Couldn’t load sets"
          error={error}
          retrying={isFetching}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : null}
      {serviceTypeId === null ? null : (
        <ServiceTypeSets serviceTypeId={serviceTypeId} />
      )}
    </PageShell>
  );
};

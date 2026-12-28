import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import {
  setSongsOf,
  songsSung,
} from "@pcobooster/planning-center-models/recent-sets";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Plus, Repeat } from "@pcobooster/ui/icons";
import { Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { CopySetListButton } from "@/components/schedule/copy-set-list";
import { SongKeyMenu } from "@/components/schedule/plan-item-inline-editors";
import { AddSongToSet } from "@/components/songs/add-song-to-set";
import { NewSongMark } from "@/components/songs/new-song-mark";
import { RepeatSetDialog } from "@/components/songs/repeat-set-dialog";
import { ServiceTypeSongsPage } from "@/components/songs/service-type-songs-page";
import { SongLink } from "@/components/songs/song-link";
import {
  RecentSetsSkeleton,
  SetSongsSkeleton,
} from "@/components/songs/songs-skeletons";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
} from "@/components/ui/panel";
import { useEditSet } from "@/hooks/use-edit-set";
import { useKeptState } from "@/hooks/use-kept-state";
import { useNewSongs } from "@/hooks/use-new-songs";
import { usePlanItems } from "@/hooks/use-plan-items";
import { useCanEditPlans } from "@/hooks/use-planning-center-access";
import { useRecentSets } from "@/hooks/use-recent-sets";
import { useSendHeldRemovals } from "@/hooks/use-send-held-removals";
import { useServiceTypes } from "@/hooks/use-service-types";
import { readFailureOf } from "@/lib/load-failure";
import { planSubtitlesOf } from "@/lib/plan-heading";
import { formatDayKey } from "@/lib/team-health";
import { cn } from "@/lib/utils";

/** The song under the pointer, so every set that has it can show where. */
interface PointedSong {
  readonly songId: string | null;
  readonly point: (songId: string | null) => void;
}

const NO_ITEMS: ReadonlySet<string> = new Set();

const SetSongs = ({
  songs,
  newSongs,
  pointed,
  renderKey,
}: {
  songs: readonly PlanItem[];
  /** Ids of the items whose song is new to the church. */
  newSongs: ReadonlySet<string>;
  pointed: PointedSong;
  /** A song's key as something to change; null where the set is only read. */
  renderKey: ((item: PlanItem) => ReactElement | null) | null;
}) => (
  <ol className="flex flex-col">
    {songs.map((item) => (
      <li
        key={item.id}
        className={cn(
          "relative -mx-2 flex items-baseline gap-3 rounded-lg px-2 py-1 text-sm",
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
              keyId={item.key?.id ?? null}
              wholeRow
            >
              {item.title}
            </SongLink>
          )}
        </span>
        {newSongs.has(item.id) ? <NewSongMark /> : null}
        <span className="ml-auto shrink-0 text-sm font-medium tabular-nums">
          {renderKey !== null && item.song !== null
            ? renderKey(item)
            : keyLabelOf(item.key)}
        </span>
      </li>
    ))}
  </ol>
);

const SetBody = ({
  serviceTypeId,
  plan: { id: planId, sortDate },
  newSongs,
  pointed,
  canEdit,
  dateLabel,
  renderAction,
}: {
  serviceTypeId: string;
  plan: DatedPlan;
  newSongs: ReadonlySet<string>;
  pointed: PointedSong;
  /** Whether a song's key can be changed and the song taken off. */
  canEdit: boolean;
  dateLabel: string;
  /** Follows the songs once they have loaded, so a repeat can be seen before adding. */
  renderAction: (items: readonly PlanItem[]) => ReactElement | null;
}) => {
  const items = usePlanItems(serviceTypeId, planId, false);
  const { heldIds, changeKey, remove } = useEditSet(serviceTypeId, planId);
  const failure = readFailureOf([items]);
  if (failure !== null) {
    return <InlineRetry label="Couldn’t load these songs." failure={failure} />;
  }
  const { data } = items;
  if (data === undefined) {
    return <SetSongsSkeleton />;
  }
  const set = setSongsOf(data);
  const isShown = ({ id }: PlanItem) => !heldIds.has(id);
  const songs = set.songs.filter(isShown);
  const spares = set.spares.flatMap(({ reason, songs: spare }) => {
    const shown = spare.filter(isShown);
    return shown.length === 0 ? [] : [{ reason, songs: shown }];
  });
  const rows = {
    newSongs,
    pointed,
    renderKey: canEdit
      ? (item: PlanItem) => (
          <SongKeyMenu
            item={item}
            isQuiet
            serviceTypeId={serviceTypeId}
            onChange={(arrangement, key) => {
              changeKey(item, arrangement, key);
            }}
            onRemove={() => {
              remove(item, dateLabel);
            }}
          />
        )
      : null,
  };
  return (
    <>
      {songs.length === 0 && spares.length === 0 ? (
        <p className="text-muted-foreground py-1 text-sm">No songs</p>
      ) : null}
      {songs.length === 0 ? null : <SetSongs songs={songs} {...rows} />}
      {spares.map((group) => (
        <Fragment key={group.reason}>
          <h4 className="text-muted-foreground pt-1 text-xs font-medium">
            {group.reason}
          </h4>
          <SetSongs songs={group.songs} {...rows} />
        </Fragment>
      ))}
      <div className="flex items-center">
        {renderAction(data)}
        <CopySetListButton
          lengths={[{ time: null, items: data.filter(isShown) }]}
          planDate={sortDate}
          className="ml-auto"
        />
      </div>
    </>
  );
};

const SetHeading = ({
  serviceTypeId,
  plan,
  subtitle,
  timeZone,
}: {
  serviceTypeId: string;
  plan: DatedPlan;
  /** The plan's title and series, when it has any of its own. */
  subtitle: string | null;
  timeZone: string;
}) => (
  <div>
    <h3 className="text-sm font-medium">
      <Link
        to="/services/$serviceTypeId/plans/$planId/$view"
        params={{ serviceTypeId, planId: plan.id, view: "plan" }}
        className="-my-1.5 inline-block py-1.5 underline-offset-4 hover:underline"
      >
        {formatCalendarDateLabel(plan.sortDate, timeZone, "weekdayMonthDay")}
      </Link>
    </h3>
    {subtitle === null ? null : (
      <p className="text-muted-foreground truncate text-sm">{subtitle}</p>
    )}
  </div>
);

const SetsSection = ({
  title,
  serviceTypeId,
  serviceTypeName,
  plans,
  timeZone,
  newSongs = NO_ITEMS,
  pointed,
  canEdit = false,
  renderAction,
}: {
  title: string;
  serviceTypeId: string;
  serviceTypeName: string;
  plans: readonly DatedPlan[];
  timeZone: string;
  newSongs?: ReadonlySet<string>;
  pointed: PointedSong;
  canEdit?: boolean;
  renderAction: (
    plan: DatedPlan,
    items: readonly PlanItem[]
  ) => ReactElement | null;
}) => {
  const { shared, subtitles } = planSubtitlesOf(serviceTypeName, plans);
  return plans.length === 0 ? null : (
    <Panel>
      <PanelHeading title={title} summary={shared ?? undefined} />
      <PanelBody>
        <PanelCells className="@xl:grid-cols-2 @4xl:grid-cols-3">
          {plans.map((plan) => (
            <li key={plan.id} className="flex min-w-0 flex-col gap-1.5 p-3.5">
              <SetHeading
                serviceTypeId={serviceTypeId}
                plan={plan}
                subtitle={subtitles.get(plan.id) ?? null}
                timeZone={timeZone}
              />
              <SetBody
                serviceTypeId={serviceTypeId}
                plan={plan}
                newSongs={newSongs}
                pointed={pointed}
                canEdit={canEdit}
                dateLabel={formatCalendarDateLabel(
                  plan.sortDate,
                  timeZone,
                  "monthDay"
                )}
                renderAction={(items) => renderAction(plan, items)}
              />
            </li>
          ))}
        </PanelCells>
      </PanelBody>
    </Panel>
  );
};

const SetAction = ({
  label,
  icon,
  plan,
  timeZone,
  onPress,
}: {
  label: string;
  icon: ReactNode;
  plan: DatedPlan;
  timeZone: string;
  onPress: () => void;
}) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    className="-ml-2 pointer-coarse:ml-0"
    aria-label={`${label}, ${formatCalendarDateLabel(plan.sortDate, timeZone, "weekdayMonthDay")}`}
    onClick={onPress}
  >
    {icon}
    {label}
  </Button>
);

/** One service type's sets, or the one thing to say when there are none to show. */
const ServiceTypeSets = ({ serviceTypeId }: { serviceTypeId: string }) => {
  const [pastWindows, setPastWindows] = useKeptState("songs.sets", () => 1);
  const [pointedSongId, setPointedSongId] = useState<string | null>(null);
  const pointed = { songId: pointedSongId, point: setPointedSongId };
  const {
    upcoming,
    past,
    since,
    isPending,
    isFetching,
    error,
    retry,
    timeZone,
  } = useRecentSets(serviceTypeId, pastWindows);
  const { data: serviceTypes = [] } = useServiceTypes();
  const serviceTypeName =
    serviceTypes.find(({ id }) => id === serviceTypeId)?.name ?? "";
  const canAdd = useCanEditPlans(serviceTypeId);
  useSendHeldRemovals();
  const newSongs = useNewSongs(serviceTypeId, { upcoming, past }, canAdd);
  const [adding, setAdding] = useState<{
    plan: DatedPlan;
    open: boolean;
  } | null>(null);
  const [repeating, setRepeating] = useState<{
    set: DatedPlan;
    items: readonly PlanItem[];
    open: boolean;
  } | null>(null);
  const [nextSet, ...laterSets] = upcoming;

  const nothingListed = upcoming.length === 0 && past.length === 0;

  if (nothingListed) {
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
      {nothingListed ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No plans since {formatDayKey(since)}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : null}
      <SetsSection
        title="Coming up"
        serviceTypeId={serviceTypeId}
        serviceTypeName={serviceTypeName}
        plans={upcoming}
        timeZone={timeZone}
        newSongs={newSongs}
        pointed={pointed}
        canEdit={canAdd}
        renderAction={(plan) =>
          canAdd ? (
            <SetAction
              label="Add song"
              icon={<Plus />}
              plan={plan}
              timeZone={timeZone}
              onPress={() => {
                setAdding({ plan, open: true });
              }}
            />
          ) : null
        }
      />
      {adding === null ? null : (
        <AddSongToSet
          key={adding.plan.id}
          plan={adding.plan}
          sets={upcoming}
          serviceTypeId={serviceTypeId}
          timeZone={timeZone}
          open={adding.open}
          onOpenChange={(open) => {
            setAdding({ ...adding, open });
          }}
        />
      )}
      <SetsSection
        title="Played"
        serviceTypeId={serviceTypeId}
        serviceTypeName={serviceTypeName}
        plans={past}
        timeZone={timeZone}
        pointed={pointed}
        renderAction={(set, items) =>
          canAdd && nextSet !== undefined && songsSung(items).length > 0 ? (
            <SetAction
              label="Use again"
              icon={<Repeat />}
              plan={set}
              timeZone={timeZone}
              onPress={() => {
                setRepeating({ set, items, open: true });
              }}
            />
          ) : null
        }
      />
      {repeating === null || nextSet === undefined ? null : (
        <RepeatSetDialog
          open={repeating.open}
          onOpenChange={(open) => {
            setRepeating({ ...repeating, open });
          }}
          set={repeating.set}
          items={repeating.items}
          sets={[nextSet, ...laterSets]}
          serviceTypeId={serviceTypeId}
          timeZone={timeZone}
        />
      )}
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
export const RecentSetsPage = ({ type }: { type: string | undefined }) => (
  <ServiceTypeSongsPage
    view="sets"
    type={type}
    skeleton={<RecentSetsSkeleton />}
  >
    {(serviceTypeId) => <ServiceTypeSets serviceTypeId={serviceTypeId} />}
  </ServiceTypeSongsPage>
);

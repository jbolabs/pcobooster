import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  formatCountdown,
  paceLabel,
  secondsLeft,
} from "@pcobooster/planning-center-models/live-service";
import type {
  LiveService,
  UpcomingItem,
} from "@pcobooster/planning-center-models/live-service";
import { notesFor } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  formatTimeOfDay,
  keyLabelOf,
} from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { LoadErrorPage } from "@/components/load-error";
import { NotesMenu } from "@/components/schedule/notes-menu";
import { buttonVariants } from "@/components/ui/button-variants";
import { Spinner } from "@/components/ui/spinner";
import { useLiveService } from "@/hooks/use-live-service";
import { useNoteCategory } from "@/hooks/use-note-category";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { cn } from "@/lib/utils";

const MS_PER_SECOND = 1000;
const COUNTDOWN_FROM_SECONDS = 60 * 60;
/** Under a minute behind or ahead is on time, and a stage doesn't need to know. */
const LATE_AFTER_SECONDS = 60;

/** What a player or the booth checks first: "G · 72 bpm", or who has a spoken item. */
const detailOf = (item: PlanItem): string => {
  if (item.itemType !== "song") {
    return item.description.trim();
  }
  const bpm = item.arrangement?.bpm ?? null;
  return [keyLabelOf(item.key), bpm === null ? null : `${String(bpm)} bpm`]
    .filter((part) => part !== null)
    .join(" · ");
};

/** A team's cues for one item. One team's need no name; everyone's say whose they are. */
const Cues = ({
  item,
  category,
  size,
}: {
  item: PlanItem;
  category: string | null;
  size: "now" | "next";
}) => {
  const notes = notesFor(item, category);
  return notes.length === 0 ? null : (
    <ul
      className={cn(
        "grid gap-x-4 gap-y-1.5 text-pretty",
        category === null && "grid-cols-[auto_minmax(0,1fr)]",
        size === "now" ? "text-xl sm:text-2xl" : "text-lg sm:text-xl"
      )}
    >
      {notes.map((note) => (
        <li key={note.id} className="col-span-full grid grid-cols-subgrid">
          {category === null ? (
            <span className="text-muted-foreground">{note.category}</span>
          ) : null}
          <span className="whitespace-pre-line">{note.content}</span>
        </li>
      ))}
    </ul>
  );
};

/** The item on now, or the wait before the first one: a name over the largest clock that fits. */
const Now = ({
  title,
  detail,
  clock,
  over = false,
  children,
}: {
  title: string;
  detail: string;
  clock: string | null;
  over?: boolean;
  children?: ReactNode;
}) => (
  <section aria-label="Now" className="flex min-w-0 flex-col gap-4 sm:gap-6">
    <div className="flex flex-col gap-1">
      <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-6xl">
        {title}
      </h1>
      {detail === "" ? null : (
        <p className="text-muted-foreground text-xl sm:text-2xl">{detail}</p>
      )}
    </div>
    {clock === null ? null : (
      <p
        role="timer"
        className="text-stage-clock leading-none font-semibold tracking-tighter tabular-nums"
      >
        <span className={over ? "text-status-declined" : undefined}>
          {clock}
        </span>
      </p>
    )}
    {children}
  </section>
);

const Upcoming = ({
  upcoming,
  category,
  timeZone,
}: {
  upcoming: readonly UpcomingItem[];
  category: string | null;
  timeZone: string;
}) => {
  const [next, ...later] = upcoming;
  if (next === undefined) {
    return null;
  }
  const timeOf = ({ startsAt }: UpcomingItem) =>
    startsAt === null ? null : (
      <span className="text-muted-foreground shrink-0 font-normal tabular-nums">
        {formatTimeOfDay(startsAt, timeZone)}
      </span>
    );
  const detail = detailOf(next.item);
  return (
    <section aria-label="Next" className="flex min-h-0 min-w-0 flex-col gap-8">
      <div className="bg-card flex flex-col gap-3 rounded-3xl p-5 sm:p-6">
        <p className="text-muted-foreground font-medium">Next</p>
        <div className="flex flex-col gap-1">
          <h2 className="flex items-baseline justify-between gap-4 text-2xl font-semibold tracking-tight sm:text-3xl">
            <span className="min-w-0 text-balance">{next.item.title}</span>
            <span className="text-lg sm:text-xl">{timeOf(next)}</span>
          </h2>
          {detail === "" ? null : (
            <p className="text-muted-foreground text-lg">{detail}</p>
          )}
        </div>
        <Cues item={next.item} category={category} size="next" />
      </div>
      {later.length === 0 ? null : (
        <ol className="flex flex-col gap-3 px-5 text-lg sm:px-6">
          {later.map((entry) => (
            <li key={entry.item.id} className="flex justify-between gap-4">
              <span className="min-w-0 truncate">{entry.item.title}</span>
              {timeOf(entry)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

const Running = ({
  service,
  now,
  category,
}: {
  service: Extract<LiveService, { phase: "running" }>;
  now: Date;
  category: string | null;
}) => {
  const { current, startedAt } = service;
  const left = secondsLeft(current, startedAt, now);
  const elapsed = Math.max(
    0,
    Math.floor((now.getTime() - startedAt.getTime()) / MS_PER_SECOND)
  );
  return (
    <Now
      title={current.title}
      detail={detailOf(current)}
      clock={formatCountdown(left ?? elapsed)}
      over={left !== null && left < 0}
    >
      <Cues item={current} category={category} size="now" />
    </Now>
  );
};

const Waiting = ({
  startsAt,
  now,
  timeZone,
}: {
  startsAt: Date;
  now: Date;
  timeZone: string;
}) => {
  const seconds = Math.ceil(
    (startsAt.getTime() - now.getTime()) / MS_PER_SECOND
  );
  if (seconds <= 0) {
    return (
      <Now title="Waiting for Services LIVE to start" detail="" clock={null} />
    );
  }
  return seconds <= COUNTDOWN_FROM_SECONDS ? (
    <Now title="Starts in" detail="" clock={formatCountdown(seconds)} />
  ) : (
    <Now
      title={`Starts ${formatTimeOfDay(startsAt, timeZone)}`}
      detail={formatCalendarDateLabel(startsAt, timeZone, "weekdayMonthDay")}
      clock={null}
    />
  );
};

const Pace = ({
  service,
  timeZone,
}: {
  service: LiveService | null;
  timeZone: string;
}) => {
  if (service?.phase !== "running" || service.behind === null) {
    return null;
  }
  return (
    <p className="flex gap-x-3 text-lg font-medium tabular-nums max-sm:order-last max-sm:basis-full sm:text-xl">
      <span
        className={cn(
          service.behind >= LATE_AFTER_SECONDS && "text-status-scheduled"
        )}
      >
        {paceLabel(service.behind)}
      </span>
      {service.endsAt === null ? null : (
        <span className="text-muted-foreground">
          Ends {formatTimeOfDay(service.endsAt, timeZone)}
        </span>
      )}
    </p>
  );
};

const Centered = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-1 items-center justify-center p-6">{children}</div>
);

/** Dark from the first paint, so opening it never lights up a dim room. */
export const LivePageFallback = () => (
  <main
    aria-busy
    className="dark bg-background text-foreground fixed inset-0 flex"
  >
    <Centered>
      <Spinner aria-label="Loading the service" />
    </Centered>
  </main>
);

const LiveBody = ({
  live,
  category,
  timeZone,
}: {
  live: ReturnType<typeof useLiveService>;
  category: string | null;
  timeZone: string;
}) => {
  const { service, now } = live;
  if (live.error !== null) {
    return (
      <Centered>
        <LoadErrorPage
          title="Couldn't load the service"
          error={live.error}
          retrying={live.isRetrying}
          onRetry={live.handleRetry}
        />
      </Centered>
    );
  }
  if (live.isLoading) {
    return (
      <Centered>
        <Spinner aria-label="Loading the service" />
      </Centered>
    );
  }
  if (service === null || service.phase === "finished") {
    return (
      <Centered>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
          {service === null ? "No service times" : "Service finished"}
        </h1>
      </Centered>
    );
  }
  return (
    <div className="grid flex-1 grid-cols-1 content-start gap-10 px-4 pt-6 sm:px-8 lg:gap-12 landscape:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] landscape:gap-8">
      {service.phase === "running" ? (
        <Running service={service} now={now} category={category} />
      ) : (
        <Waiting startsAt={service.startsAt} now={now} timeZone={timeZone} />
      )}
      <Upcoming
        upcoming={service.upcoming}
        category={category}
        timeZone={timeZone}
      />
    </div>
  );
};

/**
 * What's happening now, what's next, and one team's cues, readable across a room. It follows
 * Services LIVE and never controls it. Always dark, for a stage or a booth.
 */
export const LivePage = ({
  serviceTypeId,
  planId,
}: {
  serviceTypeId: string;
  planId: string;
}) => {
  useWakeLock();
  const live = useLiveService(serviceTypeId, planId);
  const timeZone = useOrganizationTimeZone();
  const { categories, category, chooseCategory } = useNoteCategory(live.items);
  return (
    <main className="dark bg-background text-foreground fixed inset-0 flex flex-col overflow-y-auto overscroll-contain">
      <header className="pt-safe-3 bg-background sticky top-0 z-10 flex shrink-0 flex-wrap items-center gap-x-6 px-4 pb-3 sm:px-8">
        <time className="text-muted-foreground text-lg font-medium tabular-nums sm:text-xl">
          {formatTimeOfDay(live.now, timeZone)}
        </time>
        {live.isBehindLive ? (
          <output className="text-status-scheduled text-lg font-medium max-sm:order-last max-sm:basis-full sm:text-xl">
            Reconnecting…
          </output>
        ) : (
          <Pace service={live.service} timeZone={timeZone} />
        )}
        <div className="ml-auto flex items-center gap-2">
          {categories.length < 2 ? null : (
            <NotesMenu
              dark
              categories={categories}
              category={category}
              onChoose={chooseCategory}
            />
          )}
          <Link
            to="/services/$serviceTypeId/plans/$planId/$view"
            params={{ serviceTypeId, planId, view: "plan" }}
            aria-label="Close"
            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
          >
            <X />
          </Link>
        </div>
      </header>
      <LiveBody live={live} category={category} timeZone={timeZone} />
      <div className="pb-safe-6 shrink-0" />
    </main>
  );
};

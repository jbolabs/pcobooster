import { ChevronRight, CircleAlert } from "@pcobooster/ui/icons";
import type { CSSProperties, ReactNode } from "react";

import { DemoButton } from "../ui/demo-control";
import {
  navigateDemo,
  slotSummary,
  useAssignments,
  useSlotTotals,
} from "./demo-model";
import type { PlanView } from "./demo-model";
import { PositionGlyph } from "./demo-parts";
import { teams, times } from "./fixtures";
import type { DemoPlanItem, DemoTeam } from "./fixtures";
import { usePlanItems } from "./plan-model";

import styles from "./product-demo.module.css";

interface Check {
  readonly id: string;
  readonly label: string;
  readonly view: PlanView;
}

interface TeamStaffing {
  readonly team: DemoTeam;
  readonly confirmed: number;
  readonly pending: number;
  readonly open: number;
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const share = (count: number, total: number) =>
  total === 0 ? "0%" : `${(count / total) * 100}%`;

interface PlanSummary {
  readonly songs: readonly DemoPlanItem[];
  readonly songsWithoutKey: number;
}

const usePlanSummary = (): PlanSummary => {
  const items = usePlanItems();
  const songs = items.filter((item) => item.kind === "song");
  return {
    songs,
    songsWithoutKey: songs.filter((item) => item.songKey === undefined).length,
  };
};

const useStaffing = () => {
  const assignments = useAssignments();
  const totals = useSlotTotals();
  const byTeam: TeamStaffing[] = [];
  for (const team of teams) {
    let confirmed = 0;
    let pending = 0;
    let open = 0;
    for (const position of team.positions) {
      const summary = slotSummary(position, assignments, totals);
      const slots = assignments[position.id] ?? [];
      const slotsConfirmed = slots.filter(
        (slot) => slot.status === "confirmed"
      ).length;
      confirmed += slotsConfirmed;
      pending += summary.filled - slotsConfirmed;
      open += summary.open;
    }
    byTeam.push({ team, confirmed, pending, open });
  }
  const sum = (pick: (entry: TeamStaffing) => number) =>
    byTeam.reduce((total, entry) => total + pick(entry), 0);
  const confirmed = sum((entry) => entry.confirmed);
  const pending = sum((entry) => entry.pending);
  const open = sum((entry) => entry.open);
  return {
    confirmed,
    pending,
    open,
    total: confirmed + pending + open,
    byTeam,
  };
};

type Staffing = ReturnType<typeof useStaffing>;

/** What's left to do, each line opening the view that fixes it. */
const buildChecks = (staffing: Staffing, summary: PlanSummary): Check[] => {
  const checks: Check[] = [];
  if (staffing.open > 0) {
    checks.push({
      id: "positions",
      label: `${plural(staffing.open, "position needs", "positions need")} someone`,
      view: "assign",
    });
  }
  if (staffing.pending > 0) {
    checks.push({
      id: "responses",
      label: `${plural(staffing.pending, "person hasn’t", "people haven’t")} responded`,
      view: "lineup",
    });
  }
  if (summary.songsWithoutKey > 0) {
    checks.push({
      id: "keys",
      label: `${plural(summary.songsWithoutKey, "song has", "songs have")} no key`,
      view: "plan",
    });
  }
  return checks;
};

const viewLabel: Record<PlanView, string> = {
  overview: "Overview",
  assign: "Assign",
  lineup: "Lineup",
  plan: "Order",
  times: "Times",
  practice: "Practice",
  brief: "Brief",
};

/**
 * A titled block of rows: a tinted top row, then rows divided by hairlines. With an `action`,
 * the whole top row opens that view.
 */
export const OverviewCard = ({
  title,
  summary,
  action,
  className,
  children,
}: {
  title: string;
  summary?: string;
  action?: PlanView;
  className?: string;
  children?: ReactNode;
}) => (
  <section className={`${styles["overview-card"]} ${className ?? ""}`}>
    <header className={styles["overview-card-head"]}>
      <h3>{title}</h3>
      {summary === undefined ? null : <p>{summary}</p>}
      {action === undefined ? null : (
        <>
          <ChevronRight
            aria-hidden
            size={16}
            className={styles["row-chevron"]}
          />
          <DemoButton
            variant="cover"
            aria-label={`${title}. Open ${viewLabel[action]}`}
            onClick={() => {
              navigateDemo({ view: action });
            }}
          />
        </>
      )}
    </header>
    {children}
  </section>
);

/** Confirmed, then pending, over an empty track for open slots. */
const FilledBar = ({ confirmed, pending, open }: TeamStaffing) => {
  const total = confirmed + pending + open;
  const shares: CSSProperties & {
    "--confirmed-share": string;
    "--pending-share": string;
  } = {
    "--confirmed-share": share(confirmed, total),
    "--pending-share": share(pending, total),
  };
  return (
    <span aria-hidden className={styles["filled-bar"]} style={shares}>
      <span data-tone="confirmed" />
      <span data-tone="pending" />
    </span>
  );
};

const describeReadiness = (left: number): string => {
  if (left === 0) {
    return "Ready";
  }
  return left === 1 ? "1 thing left to do" : `${left} things left to do`;
};

const ReadinessCard = ({
  staffing,
  summary,
}: {
  staffing: Staffing;
  summary: PlanSummary;
}) => {
  const checks = buildChecks(staffing, summary);
  return (
    <OverviewCard
      title="Readiness"
      summary={describeReadiness(checks.length)}
      className={styles["overview-wide"]}
    >
      {checks.length === 0 ? null : (
        <ul className={styles["readiness-list"]}>
          {checks.map((check) => (
            <li key={check.id}>
              <DemoButton
                variant="panel-row"
                aria-label={`${check.label}. Open ${viewLabel[check.view]}`}
                onClick={() => {
                  navigateDemo({ view: check.view });
                }}
              >
                <CircleAlert
                  aria-hidden
                  size={16}
                  className={styles["check-todo"]}
                />
                <span className={`${styles.truncate} ${styles.grow}`}>
                  {check.label}
                </span>
                <ChevronRight
                  aria-hidden
                  size={16}
                  className={styles["row-chevron"]}
                />
              </DemoButton>
            </li>
          ))}
        </ul>
      )}
    </OverviewCard>
  );
};

/** The team's positions that still need someone. */
const useOpenPositions = () => {
  const assignments = useAssignments();
  const totals = useSlotTotals();
  return (team: DemoTeam) =>
    team.positions.filter(
      (position) => slotSummary(position, assignments, totals).open > 0
    );
};

const PeopleCard = ({ staffing }: { staffing: Staffing }) => {
  const openPositions = useOpenPositions();
  return (
    <OverviewCard
      title="People"
      summary={`${staffing.confirmed + staffing.pending} of ${staffing.total} filled`}
      action="lineup"
    >
      <ul>
        {staffing.byTeam.map((entry) => {
          const { team, confirmed, pending, open } = entry;
          const filled = confirmed + pending;
          const needed = openPositions(team);
          const [firstNeeded] = needed;
          const needs =
            firstNeeded === undefined
              ? null
              : `Needs ${needed.map(({ name }) => name).join(", ")}`;
          return (
            <li key={team.id}>
              <DemoButton
                variant="panel-row"
                aria-label={[
                  team.name,
                  `${filled} of ${filled + open} filled`,
                  ...(needs === null ? [] : [needs]),
                ].join(", ")}
                onClick={() => {
                  navigateDemo(
                    firstNeeded === undefined
                      ? { view: "lineup" }
                      : { view: "assign", positionId: firstNeeded.id }
                  );
                }}
              >
                <PositionGlyph icon={team.icon} />
                <span className={styles["team-staffing"]}>
                  <span className={styles["team-line"]}>
                    <span className={`${styles.truncate} ${styles.grow}`}>
                      {team.name}
                    </span>
                    <FilledBar {...entry} />
                    <span
                      className={styles["team-count"]}
                      data-open={open > 0 ? "" : undefined}
                    >
                      {filled}/{filled + open}
                    </span>
                  </span>
                  {needs === null ? null : (
                    <span className={styles["muted-inline"]}>{needs}</span>
                  )}
                </span>
              </DemoButton>
            </li>
          );
        })}
      </ul>
    </OverviewCard>
  );
};

const SongsCard = ({ summary }: { summary: PlanSummary }) => (
  <OverviewCard
    title="Songs"
    summary={plural(summary.songs.length, "song", "songs")}
    action="plan"
  >
    <ol>
      {summary.songs.map((song, index) => (
        <li key={song.id} className={styles["overview-line"]}>
          <span className={styles["line-number"]}>{index + 1}</span>
          <span className={`${styles.truncate} ${styles.grow}`}>
            {song.title}
          </span>
          {song.songKey === undefined ? (
            <span className={styles["no-key"]}>No key</span>
          ) : (
            <span className={styles["song-key"]}>{song.songKey}</span>
          )}
        </li>
      ))}
    </ol>
  </OverviewCard>
);

const TimesCard = () => (
  <OverviewCard title="Times" action="times">
    <ul>
      {times.map((time) => (
        <li key={time.id} className={styles["overview-line"]}>
          <span className={styles["line-day"]}>{time.day}</span>
          <span className={`${styles["muted-inline"]} ${styles.grow}`}>
            {time.start}
          </span>
          <span
            className={
              time.type === "rehearsal" ? styles["muted-inline"] : undefined
            }
          >
            {time.name}
          </span>
        </li>
      ))}
    </ul>
  </OverviewCard>
);

/** A plan's home: what's left to do, and a way into each view. */
export const OverviewView = () => {
  const staffing = useStaffing();
  const summary = usePlanSummary();
  return (
    <div className={styles.overview}>
      <ReadinessCard staffing={staffing} summary={summary} />
      <div className={styles["overview-column"]}>
        <PeopleCard staffing={staffing} />
        <TimesCard />
      </div>
      <SongsCard summary={summary} />
    </div>
  );
};

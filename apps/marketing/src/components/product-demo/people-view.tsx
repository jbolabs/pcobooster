import {
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import { Search } from "@pcobooster/ui/icons";
import { useState } from "react";

import { DemoSearchInput } from "../ui/demo-control";
import {
  findPosition,
  fullName,
  monthDayLabel,
  tirednessOf,
  weekdayMonthDayLabel,
} from "./demo-model";
import { Avatar, PageTitle } from "./demo-parts";
import { initialAssignments, people } from "./fixtures";
import type { DemoPerson } from "./fixtures";
import { OverviewCard } from "./overview-view";

import styles from "./product-demo.module.css";

const DAYS_PER_WEEK = 7;
/** Rehearsals fall on the Thursday before their Sunday, as in the history strip. */
const REHEARSAL_DAYS_BEFORE_SUNDAY = 3;
/** The app's serving-day windows, in days. */
const LAST_30_DAYS = 30;
const LAST_90_DAYS = 90;
/** Each list's rows in the showcase beside page copy. */
const COMPACT_ROWS = 3;
/** Serving days in 30 the app calls a heavy load: never below weekly. */
const HEAVY_LOAD_DAYS = 4;
/** Days without serving, and with nothing scheduled, before someone is due for a slot. */
const DUE_FLOOR_DAYS = 42;
/** The app names someone's two most-served positions. */
const ROLE_COUNT = 2;

const positionNames = (entry: DemoPerson): string =>
  entry.positionIds
    .map((positionId) => findPosition(positionId)?.position.name)
    .filter((name) => name !== undefined)
    .join(", ");

/** Their most-served positions, most served first, or their teams before they have served. */
const roles = (entry: DemoPerson): string => {
  const counts = new Map<string, number>();
  for (const item of entry.served) {
    counts.set(item.positionId, (counts.get(item.positionId) ?? 0) + 1);
  }
  const served = [...counts.entries()]
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, ROLE_COUNT)
    .flatMap(([positionId]) => findPosition(positionId)?.position.name ?? []);
  if (served.length > 0) {
    return served.join(", ");
  }
  const teams = new Set(
    entry.positionIds.flatMap(
      (positionId) => findPosition(positionId)?.team.name ?? []
    )
  );
  return [...teams].join(", ");
};

const services = (entry: DemoPerson) =>
  entry.served.filter((item) => item.rehearsal !== true);

/** How many days ago each service or rehearsal was. */
const servingDaysAgo = (entry: DemoPerson): number[] =>
  entry.served.map(
    (item) =>
      item.weeksAgo * DAYS_PER_WEEK +
      (item.rehearsal === true ? REHEARSAL_DAYS_BEFORE_SUNDAY : 0)
  );

/** Serving days, services and rehearsals alike, in the last `days`. */
const servedDays = (entry: DemoPerson, days: number): number =>
  servingDaysAgo(entry).filter((ago) => ago <= days).length;

const daysSinceServed = (entry: DemoPerson): number | null => {
  const days = servingDaysAgo(entry);
  return days.length === 0 ? null : Math.min(...days);
};

/** "8 days ago", "3 weeks ago", "2 months ago", as the app words it. */
const daysAgoLabel = (days: number): string => {
  if (days < 14) {
    return `${days} days ago`;
  }
  return days < 60
    ? `${Math.round(days / DAYS_PER_WEEK)} weeks ago`
    : `${Math.round(days / 30)} months ago`;
};

const assignedOnPlan = (entry: DemoPerson) =>
  Object.values(initialAssignments).some((slots) =>
    slots.some((slot) => slot.personId === entry.id)
  );

const lastServed = (entry: DemoPerson): string => {
  const weeks = services(entry).map((item) => item.weeksAgo);
  return weeks.length === 0
    ? "Not in 6 months"
    : monthDayLabel(-Math.min(...weeks) * DAYS_PER_WEEK);
};

const nextScheduled = (entry: DemoPerson): string => {
  if (assignedOnPlan(entry)) {
    return monthDayLabel(0);
  }
  const weeks = entry.upcoming.map((item) => item.weeksAhead);
  return weeks.length === 0
    ? "Not scheduled"
    : monthDayLabel(Math.min(...weeks) * DAYS_PER_WEEK);
};

/** Why someone is worth a check-in, as the app words it. */
const checkInReason = (entry: DemoPerson): string | null => {
  if (entry.declined !== undefined) {
    return "Declined 2 of 5 requests in 6 months";
  }
  const days = servedDays(entry, LAST_30_DAYS);
  return days >= HEAVY_LOAD_DAYS ? `Served ${days} days in the last 30` : null;
};

const roster = people.filter((entry) => entry.blockedOut !== true);
const servedCount = roster.filter(
  (entry) => servedDays(entry, LAST_90_DAYS) > 0
).length;
const tiredCount = roster.filter(
  (entry) => tirednessLevel(tirednessOf(entry)) === "tired"
).length;
const scheduledCount = roster.filter(
  (entry) => assignedOnPlan(entry) || entry.upcoming.length > 0
).length;
const pendingEntries = people
  .filter((entry) =>
    Object.values(initialAssignments).some((slots) =>
      slots.some(
        (slot) => slot.personId === entry.id && slot.status === "pending"
      )
    )
  )
  .toSorted((a, b) => fullName(a).localeCompare(fullName(b)));
const byName = (a: DemoPerson, b: DemoPerson) =>
  fullName(a).localeCompare(fullName(b));
const checkIn = people
  .filter((entry) => checkInReason(entry) !== null)
  .toSorted(byName);
/** Longest since they served first; nobody due in the sample has a usual gap yet. */
const due = roster
  .filter((entry) => {
    const since = daysSinceServed(entry);
    return (
      !assignedOnPlan(entry) &&
      entry.upcoming.length === 0 &&
      (since === null || since >= DUE_FLOOR_DAYS)
    );
  })
  .toSorted(
    (a, b) =>
      (daysSinceServed(b) ?? -1) - (daysSinceServed(a) ?? -1) || byName(a, b)
  );

const dueReason = (entry: DemoPerson): string => {
  const since = daysSinceServed(entry);
  return since === null
    ? "No serving in the last 6 months"
    : `Last served ${daysAgoLabel(since)}`;
};

interface PeopleList {
  readonly title: string;
  readonly entries: readonly DemoPerson[];
  /** Why each person is on the list. */
  readonly reason: (entry: DemoPerson) => string | null;
}

const attentionLists: readonly PeopleList[] = [
  {
    title: "Haven’t responded",
    entries: pendingEntries,
    reason: () => `Pending for ${weekdayMonthDayLabel(0)}`,
  },
  { title: "Check in", entries: checkIn, reason: checkInReason },
  { title: "Due for a slot", entries: due, reason: dueReason },
];

const everyone: PeopleList = {
  title: "Everyone",
  entries: roster.toSorted(byName),
  reason: () => null,
};

const PersonRow = ({
  entry,
  reason,
}: {
  entry: DemoPerson;
  reason: string | null;
}) => {
  const tiredness = tirednessOf(entry);
  return (
    <li className={styles["person-row"]}>
      <span className={styles["person-cell"]}>
        <Avatar person={entry} />
        <span className={styles["person-who"]}>
          <strong className={styles.truncate}>{fullName(entry)}</strong>
          <span className={styles.truncate}>{roles(entry)}</span>
        </span>
      </span>
      <span data-column="last">{lastServed(entry)}</span>
      <span data-column="next">{nextScheduled(entry)}</span>
      <span data-column="tiredness">
        <strong>{tiredness}</strong>{" "}
        <small>{TIREDNESS_LABELS[tirednessLevel(tiredness)]}</small>
      </span>
      <span data-column="reason">{reason}</span>
    </li>
  );
};

const PeoplePanel = ({ title, entries, reason }: PeopleList) => (
  <section className={styles["overview-card"]}>
    <header className={styles["people-head"]}>
      <span>
        <h3>{title}</h3>
        <span>{entries.length}</span>
      </span>
      <span data-column="last">Last served</span>
      <span data-column="next">Next</span>
      <span data-column="tiredness">Tiredness</span>
    </header>
    <ul>
      {entries.map((entry) => (
        <PersonRow key={entry.id} entry={entry} reason={reason(entry)} />
      ))}
    </ul>
  </section>
);

const TeamSummary = () => (
  <OverviewCard title="Teams you lead">
    <dl className={styles["health-stats"]}>
      <div>
        <dt>Tired right now</dt>
        <dd>
          {tiredCount} of {roster.length}
        </dd>
      </div>
      <div>
        <dt>Served in 90 days</dt>
        <dd>
          {servedCount} of {roster.length}
        </dd>
      </div>
      <div>
        <dt>Scheduled next 30 days</dt>
        <dd>
          {scheduledCount} of {roster.length}
        </dd>
      </div>
    </dl>
  </OverviewCard>
);

/** Who to check in with and who is due to serve. `compact` shows a few rows of each list. */
export const PeopleView = ({ compact = false }: { compact?: boolean }) => {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const matches = roster.filter(
    (entry) =>
      fullName(entry).toLowerCase().includes(normalized) ||
      positionNames(entry).toLowerCase().includes(normalized)
  );

  if (compact) {
    return (
      <div className={styles.page}>
        <TeamSummary />
        {attentionLists.map((list) => (
          <PeoplePanel
            key={list.title}
            {...list}
            entries={list.entries.slice(0, COMPACT_ROWS)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageTitle title="People" />
      <DemoSearchInput
        icon={<Search aria-hidden size={15} />}
        placeholder="Search people, teams, or roles"
        aria-label="Search people"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      {normalized === "" ? (
        <>
          <TeamSummary />
          {[...attentionLists, everyone].map((list) => (
            <PeoplePanel key={list.title} {...list} />
          ))}
        </>
      ) : null}
      {normalized !== "" && matches.length > 0 ? (
        <PeoplePanel title="Matches" entries={matches} reason={() => null} />
      ) : null}
      {matches.length === 0 ? (
        <p className={styles.empty}>No one matches “{query.trim()}”.</p>
      ) : null}
    </div>
  );
};

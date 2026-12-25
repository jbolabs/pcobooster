import { Clock3, ListMusic, Users } from "lucide-react";

import {
  findPerson,
  fullName,
  slotSummary,
  useAssignments,
  useSlotTotals,
} from "./demo-model";
import { teams, times } from "./fixtures";
import type { DemoPlanItem, DemoTeam } from "./fixtures";
import { OverviewCard } from "./overview-view";
import { formatLength, itemStarts, usePlanItems } from "./plan-model";

import styles from "./product-demo.module.css";

/** The sample's first service, in seconds after midnight. */
const SERVICE_START_SECONDS = 9 * 60 * 60;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/** "9:05": the clock time an offset from the service's start falls on. */
const clockLabel = (offset: number): string => {
  const minutes = Math.floor(
    (SERVICE_START_SECONDS + offset) / SECONDS_PER_MINUTE
  );
  return `${Math.floor(minutes / MINUTES_PER_HOUR)}:${String(minutes % MINUTES_PER_HOUR).padStart(2, "0")}`;
};

const OrderRow = ({
  item,
  start,
}: {
  item: DemoPlanItem;
  start: number | undefined;
}) =>
  start === undefined ? (
    <li className={styles["overview-subhead"]}>{item.title}</li>
  ) : (
    <li className={styles["overview-line"]}>
      <span className={styles["brief-clock"]}>{clockLabel(start)}</span>
      <span className={`${styles.truncate} ${styles.grow}`}>
        {item.title}
        {item.notes === "" ? null : (
          <span className={styles["muted-inline"]}> · {item.notes}</span>
        )}
      </span>
      {item.songKey === undefined ? null : (
        <span className={styles.badge}>{item.songKey}</span>
      )}
      <span className={styles["team-count"]}>{formatLength(item.seconds)}</span>
    </li>
  );

const OrderCard = () => {
  const items = usePlanItems();
  const starts = itemStarts(items);
  return (
    <OverviewCard
      icon={<ListMusic aria-hidden size={16} />}
      title="Order"
      description="9:00 AM service"
    >
      <ol>
        {items.map((item) => (
          <OrderRow key={item.id} item={item} start={starts.get(item.id)} />
        ))}
      </ol>
    </OverviewCard>
  );
};

const TeamPositions = ({ team }: { team: DemoTeam }) => {
  const assignments = useAssignments();
  const totals = useSlotTotals();
  return (
    <>
      <h4 className={styles["overview-subhead"]}>{team.name}</h4>
      <ul>
        {team.positions.map((position) => (
          <li key={position.id} className={styles["overview-line"]}>
            <span className={styles["brief-position"]}>{position.name}</span>
            <span className={styles["brief-people"]}>
              {(assignments[position.id] ?? []).map(({ personId }) => {
                const person = findPerson(personId);
                return person === undefined ? null : (
                  <span key={personId} className={styles.truncate}>
                    {fullName(person)}
                  </span>
                );
              })}
              {slotSummary(position, assignments, totals).open > 0 ? (
                <span className={styles["no-key"]}>Open</span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
};

/** One page for someone stepping in to lead: the order, the times, and the team. */
export const BriefView = () => (
  <div className={styles.brief}>
    <OrderCard />
    <div className={styles["brief-aside"]}>
      <OverviewCard icon={<Clock3 aria-hidden size={16} />} title="Times">
        <ul>
          {times.map((time) => (
            <li key={time.id} className={styles["overview-line"]}>
              <span className={`${styles.truncate} ${styles.grow}`}>
                {time.day}
                <span className={styles["muted-inline"]}> · {time.start}</span>
              </span>
              <span className={styles["team-count"]}>{time.name}</span>
            </li>
          ))}
        </ul>
      </OverviewCard>
      <OverviewCard icon={<Users aria-hidden size={16} />} title="Team">
        {teams.map((team) => (
          <TeamPositions key={team.id} team={team} />
        ))}
      </OverviewCard>
    </div>
  </div>
);

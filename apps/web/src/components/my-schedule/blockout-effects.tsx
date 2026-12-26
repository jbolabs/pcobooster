import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  blockoutEffects,
  formatDayKey,
  joinPositions,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";

import type { PersonService } from "@/lib/person-services";

const EffectList = ({
  title,
  entries,
  orgTimeZone,
}: {
  title: string;
  entries: readonly PersonService[];
  orgTimeZone: string;
}) =>
  entries.length === 0 ? null : (
    <div className="flex flex-col gap-1 text-sm">
      <p className="font-medium">{title}</p>
      <ul className="text-muted-foreground flex flex-col gap-0.5">
        {entries.map((entry) => (
          <li key={entry.id}>
            {formatDayKey(
              formatCalendarDayInTimeZone(entry.sortDate, orgTimeZone)
            )}
            {" · "}
            {entry.serviceTypeName}
          </li>
        ))}
      </ul>
    </div>
  );

/** Names what Planning Center declines when these days are blocked, and what it keeps. */
export const BlockoutEffects = ({
  spans,
  entries,
  orgTimeZone,
  who = "You",
}: {
  /** Stretches that share no days. */
  spans: readonly DaySpan[];
  entries: readonly PersonService[];
  orgTimeZone: string;
  /** Whose days they are. */
  who?: "You" | "They";
}) => {
  const effects = spans.map((span) =>
    blockoutEffects(span, entries, orgTimeZone)
  );
  const declined = joinPositions(
    effects.flatMap((effect) => effect.declined)
  ).map(({ service }) => service);
  return (
    <>
      <EffectList
        title={
          declined.length === 1
            ? "This declines a request"
            : `This declines ${declined.length} requests`
        }
        entries={declined}
        orgTimeZone={orgTimeZone}
      />
      <EffectList
        title={`${who}’ll still be serving`}
        entries={joinPositions(effects.flatMap((effect) => effect.kept)).map(
          ({ service }) => service
        )}
        orgTimeZone={orgTimeZone}
      />
    </>
  );
};

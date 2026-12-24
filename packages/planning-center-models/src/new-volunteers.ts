import { blockoutDayRange } from "@pcobooster/planning-center-models/blockouts";
import {
  formatCalendarDayInTimeZone,
  orgCalendarDaysRefMinusItem,
} from "@pcobooster/planning-center-models/calendar";
import type { AssignedPosition } from "@pcobooster/planning-center-models/team-coverage";
import type { Blockout } from "@pcobooster/planning-center-models/types";

/** Given their first position this recently, someone is new to the team. */
const NEW_DAYS = 90;
/** Past this many serving days they have found their rhythm. */
const SETTLING_IN_DAYS = 2;

/** What is read of someone to judge whether they are new. */
interface VolunteerMember {
  readonly id: string;
  readonly rhythm: {
    readonly servedDays180: number;
    readonly nextServingOn: string | null;
  };
}

interface VolunteerPosition {
  id: string;
  name: string;
  teamId: string;
  serviceTypeId: string | null;
}

/** Someone given their first position lately who has barely served. */
export interface NewVolunteer<Member> {
  member: Member;
  /** The org day they were given their first position on these teams. */
  joinedOn: string;
  /** Days served in the last 180. */
  servedDays: number;
  /** The org day they serve next; null with nothing scheduled. */
  nextServingOn: string | null;
  /** Their first position, to schedule them in. */
  position: VolunteerPosition;
}

export interface TeamWithPositions {
  readonly team: { readonly id: string; readonly serviceTypeId: string | null };
  readonly positions: readonly AssignedPosition[];
}

interface FirstPosition {
  joinedOn: string;
  position: VolunteerPosition;
}

/** Each person's earliest position on these teams; null once a date is unknown. */
const firstPositions = (teams: readonly TeamWithPositions[]) => {
  const byPerson = new Map<string, FirstPosition | null>();
  for (const { team, positions } of teams) {
    for (const { id, name, people } of positions) {
      for (const { personId, assignedOn } of people) {
        const known = byPerson.get(personId);
        if (assignedOn === null) {
          byPerson.set(personId, null);
        } else if (
          known === undefined ||
          (known !== null && assignedOn < known.joinedOn)
        ) {
          byPerson.set(personId, {
            joinedOn: assignedOn,
            position: {
              id,
              name,
              teamId: team.id,
              serviceTypeId: team.serviceTypeId,
            },
          });
        }
      }
    }
  }
  return byPerson;
};

/**
 * People who joined these teams in the last 90 days and served at most twice. Those with nothing
 * scheduled come first, the longest waiting leading.
 */
export const computeNewVolunteers = <Member extends VolunteerMember>(
  teams: readonly TeamWithPositions[],
  members: readonly Member[],
  todayKey: string
): NewVolunteer<Member>[] => {
  const byPerson = firstPositions(teams);
  return members
    .flatMap((member): NewVolunteer<Member>[] => {
      const first = byPerson.get(member.id) ?? null;
      const { servedDays180, nextServingOn } = member.rhythm;
      return first === null ||
        servedDays180 > SETTLING_IN_DAYS ||
        orgCalendarDaysRefMinusItem(first.joinedOn, todayKey) > NEW_DAYS
        ? []
        : [{ member, ...first, servedDays: servedDays180, nextServingOn }];
    })
    .toSorted(
      (a, b) =>
        Number(a.nextServingOn !== null) - Number(b.nextServingOn !== null) ||
        a.joinedOn.localeCompare(b.joinedOn)
    );
};

/** What keeps someone from serving on a day. */
export interface DaysOff {
  readonly blockouts: readonly Blockout[];
  /** Org `YYYY-MM-DD` days they said no to. */
  readonly declinedDays: readonly string[];
}

/** The plans ahead on days they are not away for and have not declined, soonest first. */
export const plansTheyCanServe = <
  Plan extends { readonly sortDate?: Date | undefined },
>(
  plans: readonly Plan[],
  { blockouts, declinedDays }: DaysOff,
  now: Date,
  orgTimeZone: string
): (Plan & { sortDate: Date })[] => {
  const declined = new Set(declinedDays);
  const blockedRanges = blockouts.map((blockout) =>
    blockoutDayRange(blockout, orgTimeZone)
  );
  return plans
    .flatMap((plan) => {
      const { sortDate } = plan;
      if (sortDate === undefined || sortDate <= now) {
        return [];
      }
      const day = formatCalendarDayInTimeZone(sortDate, orgTimeZone);
      return declined.has(day) ||
        blockedRanges.some(({ start, end }) => day >= start && day <= end)
        ? []
        : [{ ...plan, sortDate }];
    })
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime());
};

/** The soonest of those plans. */
export const nextOpenPlan = <
  Plan extends { readonly sortDate?: Date | undefined },
>(
  plans: readonly Plan[],
  daysOff: DaysOff,
  now: Date,
  orgTimeZone: string
): (Plan & { sortDate: Date }) | null =>
  plansTheyCanServe(plans, daysOff, now, orgTimeZone)[0] ?? null;

/** "Keys · Hasn't served yet" or "Keys · Served once". */
export const describeNewVolunteer = ({
  position,
  servedDays,
}: Pick<NewVolunteer<unknown>, "position" | "servedDays">): string => {
  if (servedDays === 0) {
    return `${position.name} · Hasn't served yet`;
  }
  return `${position.name} · Served ${servedDays === 1 ? "once" : "twice"}`;
};

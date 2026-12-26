import type { PlanTimesProgress } from "@pcobooster/api/modules/planning-center/people/plan-time-pages";
import type { TirednessDay } from "@pcobooster/planning-center-models/tiredness";

export type PeopleDashboardDayKind = "service" | "rehearsal";

export interface PeopleDashboardMonth {
  year: number;
  monthIndex: number;
  label: string;
  daysInMonth: number;
  startsOnWeekday: number;
}

export interface PeopleDashboardRosterPerson {
  id: string;
  name: string;
  initials: string;
  photoThumbnailUrl: string | null;
  teams: string[];
}

/** How a person has been serving and responding; days are org `YYYY-MM-DD`. */
export interface ServingRhythm {
  lastServedOn: string | null;
  nextServingOn: string | null;
  servedDays30: number;
  servedDays90: number;
  servedDays180: number;
  upcomingDays30: number;
  /** Median days between served days in the last 180; null with too few. */
  typicalGapDays: number | null;
  /** Schedules dated in the last 180 days through today, declined included. */
  requests180: number;
  declined180: number;
  /** Upcoming schedules still unconfirmed. */
  pendingUpcoming: number;
  nextPendingOn: string | null;
  /** Upcoming org days they said no to, soonest first. */
  declinedAhead: string[];
}

/** A service or rehearsal day in a person's month, one per position, service type, and status. */
export interface PeopleDashboardMonthDay {
  day: number;
  kind: PeopleDashboardDayKind;
  positionName?: string;
  serviceTypeName?: string;
  status?: string;
  planUrl?: string;
  planPersonId?: string;
}

/** A team position someone served in the last 180 days. */
export interface ServedPosition {
  teamId: string;
  positionName: string;
  lastServedOn: string;
}

export interface PeopleDashboardActivity {
  id: string;
  rhythm: ServingRhythm;
  /** Their most common positions, most common first; empty without schedules. */
  roles: string[];
  servedPositions: ServedPosition[];
  /** Service and rehearsal days in the four weeks before and after today. */
  tirednessDays: TirednessDay[];
  monthDays: PeopleDashboardMonthDay[];
}

export type PeopleDashboardPerson = PeopleDashboardRosterPerson &
  Omit<PeopleDashboardActivity, "id">;

export interface PeopleDashboardTeam {
  id: string;
  name: string;
  serviceTypeName: string | null;
  serviceTypeId: string | null;
  personIds: string[];
}

export interface PeopleDashboardRoster {
  generatedAt: string;
  month: PeopleDashboardMonth;
  people: PeopleDashboardRosterPerson[];
  teams: PeopleDashboardTeam[];
  /** Teams the signed-in person leads; empty when they lead none or are unknown. */
  ledTeamIds: string[];
  /** Every active team they lead, also those with no members, which `teams` leaves out. */
  ledTeams: { id: string; serviceTypeId: string | null }[];
}

export interface PeopleDashboardActivityBatch {
  generatedAt: string;
  people: PeopleDashboardActivity[];
  deferredPersonIds: string[];
  requestBudget: {
    limit: number;
    planningCenterRequests: number;
    scheduleRequests: number;
    planTimeRequests: number;
  };
}

export interface PeopleDashboardPersonDetail {
  generatedAt: string;
  month: PeopleDashboardMonth;
  previousMonth: string;
  nextMonth: string;
  person: PeopleDashboardPerson;
  requestBudget: {
    limit: number;
    /** Planning Center requests the procedure sent; cached reads cost none. */
    planningCenterRequests: number;
    /**
     * Rehearsal (and other) times their plans do not list, or not read yet while
     * `continuation` is set; their assignments show on their plan's date.
     */
    unresolvedRehearsalTimes: number;
  };
  /** Plan pages left for a follow-up call; `null` once the detail is complete. */
  continuation: PlanTimesProgress | null;
}

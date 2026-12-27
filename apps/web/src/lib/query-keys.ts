import type { BlockedTimesWindow } from "@pcobooster/client/blocked-times";

export const scheduleMutationKey = ["schedule-write"] as const;

export const queryKeys = {
  accounts: () => ["planning-center-accounts"] as const,
  /** The signed-in person's Planning Center permissions in one linked account. */
  planningCenterAccess: (accountId: string | null) =>
    ["planning-center-access", accountId] as const,
  features: () => ["features"] as const,
  organizationTimeZone: () =>
    ["planning-center-organization-time-zone"] as const,
  serviceTypes: () => ["service-types"] as const,
  plans: (serviceTypeId: string | null) => ["plans", serviceTypeId] as const,
  planWindow: (serviceTypeId: string, startDay: string, days: "14" | "30") =>
    ["plans", serviceTypeId, "window", startDay, days] as const,
  usualStaffing: (serviceTypeId: string) =>
    ["usual-staffing", serviceTypeId] as const,
  staffingNeed: (serviceTypeId: string, planId: string) =>
    ["staffing-need", serviceTypeId, planId] as const,
  noteCategories: (serviceTypeId: string) =>
    ["note-categories", serviceTypeId] as const,
  planHistory: (serviceTypeId: string) =>
    ["plans", serviceTypeId, "history"] as const,
  /** Read together, so what every service type has reached is known at once. */
  pastPlans: (serviceTypeIds: readonly string[]) =>
    ["past-plans", ...serviceTypeIds] as const,
  planTemplates: (serviceTypeId: string) =>
    ["plan-templates", serviceTypeId] as const,
  planDetails: (serviceTypeId: string, planId: string) =>
    ["plan-details", serviceTypeId, planId] as const,
  adjacentPlans: (
    serviceTypeId: string,
    planId: string,
    direction: "previous" | "next"
  ) => ["adjacent-plans", serviceTypeId, planId, direction] as const,
  teamPositions: (
    serviceTypeId: string | null,
    planId: string | null,
    _seriesId: string | null
  ) => ["team-positions", serviceTypeId, planId] as const,
  serviceTypePositions: (serviceTypeId: string) =>
    ["service-type-positions", serviceTypeId] as const,
  /** Candidates for one slot, with the selected plan's roster; schedule writes patch these. */
  positionCandidates: (
    serviceTypeId: string | null,
    teamId: string | null,
    positionId: string | null,
    planId: string | null
  ) => ["people", serviceTypeId, teamId, positionId, planId] as const,
  /** Scored candidates for open seats on one plan, one list per seat, for suggesting a lineup. */
  lineupCandidates: (seatKeys: readonly string[]) =>
    ["lineup-candidates", "seats", ...seatKeys] as const,
  /** The same across several plans, grouped by plan. */
  weeksCandidates: (seatKeys: readonly string[]) =>
    ["lineup-candidates", "weeks", ...seatKeys] as const,
  /** Who could take one seat, best first. */
  seatPeople: (seatKey: string) =>
    ["lineup-candidates", "seat", seatKey] as const,
  dateChanges: (planId: string, positionId: string, personId: string) =>
    ["date-changes", planId, positionId, personId] as const,
  planWindowHistory: (dateKey: string) =>
    ["people-plan-window-history", dateKey] as const,
  candidateDetails: (
    dateKey: string,
    planId: string,
    scheduleHistory: boolean,
    personIds: readonly string[]
  ) =>
    [
      "people-candidate-details",
      dateKey,
      planId,
      scheduleHistory,
      ...personIds,
    ] as const,
  /** When one person is blocked out between two instants; a blockout write clears it with the rest. */
  blockedTimes: ({ from, to }: BlockedTimesWindow, personId: string) =>
    ["blockouts", "times", from, to, personId] as const,
  /** When everyone on a plan is blocked out around it; composed from `blockedTimes`. */
  rosterBlockouts: (
    planId: string,
    window: BlockedTimesWindow | null,
    personIds: readonly string[]
  ) =>
    [
      "roster-blockouts",
      planId,
      window?.from,
      window?.to,
      ...personIds,
    ] as const,
  /** Who on a team is away for each of these plans; composed from `blockedTimes`. */
  teamAway: (teamId: string, planIds: readonly string[]) =>
    ["team-away", teamId, ...planIds] as const,
  /** Rosters of other plans with a service starting when one of this plan's does. */
  sameTimePlans: (planId: string, times: readonly string[]) =>
    ["same-time-plans", planId, ...times] as const,
  peopleSearch: (query: string) => ["people-search", query] as const,
  peopleDashboardRoster: () => ["people-dashboard-roster"] as const,
  peopleDashboardActivity: (personIds: readonly string[]) =>
    ["people-dashboard-activity", ...personIds] as const,
  peopleDashboardPerson: (personId: string, month: string | null) =>
    ["people-dashboard-person", personId, month] as const,
  personPositions: (personId: string) =>
    ["person-positions", personId] as const,
  teamPositionPeople: (teamId: string) =>
    ["team-position-people", teamId] as const,
  /** Every person's blockouts, for a write that does not know whose it changed. */
  allBlockouts: () => ["blockouts"] as const,
  blockouts: (personId: string | null) => ["blockouts", personId] as const,
  myScheduledPlans: () => ["my-scheduled-plans"] as const,
  /** The plans one person was on in the past year; `usePeoplePastPlans` fills these in batches. */
  personPastPlans: (personId: string) =>
    ["people-past-plans", "person", personId] as const,
  peoplePastPlansBatch: (personIds: readonly string[]) =>
    ["people-past-plans", "batch", ...personIds] as const,
  peoplePastPlans: (personIds: readonly string[]) =>
    ["people-past-plans", "people", ...personIds] as const,
  /** Every past plan's songs read so far; `usePastSongs` adds to it a batch at a time. */
  pastSongs: () => ["past-songs"] as const,
  pastSongsRound: (planIds: readonly string[]) =>
    ["past-songs", "round", ...planIds] as const,
  pastSongsBatch: (planIds: readonly string[]) =>
    ["past-songs", "batch", ...planIds] as const,
  myPastYear: () => ["my-past-year"] as const,
  myBlockouts: () => ["my-blockouts"] as const,
  myBlockoutDates: (blockoutId: string) =>
    ["my-blockout-dates", blockoutId] as const,
  planItems: (serviceTypeId: string | null, planId: string | null) =>
    ["plan-items", serviceTypeId, planId] as const,
  planLive: (serviceTypeId: string, planId: string) =>
    ["plan-live", serviceTypeId, planId] as const,
  planFiles: (serviceTypeId: string, planId: string) =>
    ["plan-files", serviceTypeId, planId] as const,
  planFileLink: (
    serviceTypeId: string,
    planId: string,
    fileId: string,
    as: string
  ) => ["plan-file-link", serviceTypeId, planId, fileId, as] as const,
  planTimes: (serviceTypeId: string | null, planId: string | null) =>
    ["plan-times", serviceTypeId, planId] as const,
  planNotes: (serviceTypeId: string, planId: string) =>
    ["plan-notes", serviceTypeId, planId] as const,
  songSearch: (query: string) => ["song-search", query] as const,
  /** What a search for the first of these titles that finds anything finds. */
  writtenSong: (titles: readonly string[]) => ["written-song", titles] as const,
  songLibrary: () => ["song-library"] as const,
  songSuggestions: () => ["song-suggestions"] as const,
  /** What `song-history` holds for several songs at once. */
  songHistories: (songIds: readonly string[]) =>
    ["song-histories", songIds] as const,
  songHistory: (songId: string | null) => ["song-history", songId] as const,
  songOptions: (songId: string | null, serviceTypeId: string | null) =>
    ["song-options", songId, serviceTypeId] as const,
  songAttachments: (songId: string, arrangementId: string) =>
    ["song-attachments", songId, arrangementId] as const,
  /** A signed link, read fresh on each open and never kept. */
  songAttachmentLink: (
    songId: string,
    arrangementId: string,
    attachmentId: string,
    keyId: string | null
  ) =>
    [
      "song-attachment-link",
      songId,
      arrangementId,
      keyId,
      attachmentId,
    ] as const,
  /** A stored PDF's bytes, kept for the session so reopening it is instant. */
  songAttachmentPdf: (
    songId: string,
    arrangementId: string,
    attachmentId: string,
    keyId: string | null
  ) =>
    [
      "song-attachment-pdf",
      songId,
      arrangementId,
      keyId,
      attachmentId,
    ] as const,
  chordChartSong: (songId: string) => ["chord-chart-song", songId] as const,
  lyricsSearch: (query: string) => ["lyrics-search", query] as const,
  /** Keyed by the saved version, so each save renders again. */
  chordChartPdf: (
    arrangementId: string,
    keyId: string | null,
    updatedAt: string | null
  ) => ["chord-chart-pdf", arrangementId, keyId, updatedAt] as const,
} as const;

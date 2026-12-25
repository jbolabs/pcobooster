/**
 * Candidates per `people.candidateDetails` call. Each costs one blockout page
 * plus one page per repeating blockout near the plan date (more for long
 * lists), so a full batch usually fits one call; the rest continues.
 */
export const PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE = 16;

/** People per `people.blockedTimes` call, which costs the same pages as candidate details. */
export const PEOPLE_BLOCKED_TIMES_BATCH_SIZE = 16;

/**
 * People per `people.dashboardActivity` call. Each person costs one schedule
 * page (two at most), so a full batch stays well under the per-call budget.
 */
export const PEOPLE_DASHBOARD_ACTIVITY_BATCH_SIZE = 16;

/** People per `people.pastPlans` call: one request each, more past a hundred plans a year. */
export const PEOPLE_PAST_PLANS_BATCH_SIZE = 16;

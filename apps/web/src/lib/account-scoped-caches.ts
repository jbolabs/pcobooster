import { ACCOUNT_PANEL_CACHE_KEY } from "@/lib/account-panel-cache";
import { readBrowserStorage, writeBrowserStorage } from "@/lib/browser-storage";
import { clearChordChartDrafts } from "@/lib/chord-chart-draft";
import { clearCachedOrganizationTimeZone } from "@/lib/organization-time-zone-cache";
import { clearCachedPeopleDashboards } from "@/lib/people-dashboard-cache";
import { clearCachedPlanningCenterAccess } from "@/lib/planning-center-access-cache";
import { clearCachedPositionCandidates } from "@/lib/position-candidates-cache";
import { clearRecentPeople } from "@/lib/recent-people";
import { clearRecentSongs } from "@/lib/recent-songs";
import { clearSavedAnswers, removeStoredKeys } from "@/lib/saved-answer-cache";
import { clearCachedScheduleCatalog } from "@/lib/schedule-catalog-cache";
import { clearSeenSongs } from "@/lib/seen-songs";
import { clearSeenTimes } from "@/lib/seen-times";

/** Forgets every saved API answer; what the person wrote or chose stays. */
const clearCachedApiAnswers = (): void => {
  writeBrowserStorage(ACCOUNT_PANEL_CACHE_KEY, null);
  clearCachedPositionCandidates();
  clearCachedPeopleDashboards();
  clearSavedAnswers();
  clearCachedOrganizationTimeZone();
  clearCachedPlanningCenterAccess();
  clearCachedScheduleCatalog();
};

/** Forgets browser data saved for one organization before showing another. */
export const clearAccountScopedCaches = (): void => {
  clearCachedApiAnswers();
  clearRecentPeople();
  clearRecentSongs();
  clearSeenSongs();
  clearSeenTimes();
  clearChordChartDrafts();
};

/**
 * Raise when the API's answers change shape or transport, so answers saved by an older build
 * are dropped instead of shown. 3: answers come from the HttpApi client (`/api/v1`). 4: answers
 * are saved and read through each endpoint's Effect schema (`lib/stored-json.ts`). 5: a plan's
 * roster and items moved to `lib/plan-cache.ts`. 6: song options and the song and people searches
 * moved to `lib/saved-answer-cache.ts`.
 */
const API_CACHE_GENERATION = "6";
/** Where older builds kept answers that now live elsewhere. */
const RETIRED_KEY_PREFIXES = [
  "pcobooster:my-scheduled-plans:",
  "pcobooster:people-search:",
  "pcobooster:plan-items:",
  "pcobooster:song-options:",
  "pcobooster:song-search:",
  "pcobooster:team-positions:",
];
const API_CACHE_GENERATION_KEY = "pcobooster:api-cache-generation";

/** Drops API answers an older build saved; drafts and recent songs survive. Runs at startup. */
export const discardApiCachesFromOlderBuilds = (): void => {
  if (typeof window === "undefined") {
    return;
  }
  if (readBrowserStorage(API_CACHE_GENERATION_KEY) === API_CACHE_GENERATION) {
    return;
  }
  clearCachedApiAnswers();
  for (const prefix of RETIRED_KEY_PREFIXES) {
    removeStoredKeys(prefix);
  }
  writeBrowserStorage(API_CACHE_GENERATION_KEY, API_CACHE_GENERATION);
};

/**
 * Debug launch arguments, the same flags the Swift app read (`-PCOBMock YES`, `-PCOBRoute
 * /account`). `xcrun simctl launch <udid> com.pcobooster.ios -PCOBMock YES` puts each pair in
 * `NSUserDefaults`' argument domain, which React Native's `Settings` reads. Release builds ignore
 * every one of them.
 *
 * | Argument | Effect |
 * | --- | --- |
 * | `-PCOBMock YES` | Fixtures through the fixture transport, signed in as Jordan Hale. |
 * | `-PCOBMockSession signedIn\|signedOut\|expired\|demo` | The mock session (default `signedIn`). |
 * | `-PCOBMockLatency <ms>` | Fixture reply delay (default 250). |
 * | `-PCOBFeatures all\|none\|people\|songs` | Overrides `features.status` in mock mode. |
 * | `-PCOBAccess scheduler\|viewer` | Lowers `access.me` in mock mode: Band's leader, or a Viewer. |
 * | `-PCOBFixedNow YES` | Pins the app clock to the fixtures' anchor (Thu Oct 1 2026, 10 AM Pacific). |
 * | `-PCOBRoute <path>` | Opens a path at launch (`/account`). |
 * | `-PCOBTab services\|people\|songs\|search` | Selects a tab at launch. |
 * | `-PCOBOfflineAfter <seconds>` | Drops the connection that long after launch (mock mode). |
 * | `-PCOBPlanEditAfter <seconds>` | Someone else edits the next Sunday plan's songs that long after launch (mock mode). |
 * | `-PCOBGallery YES` | Shows the design system gallery instead of the app. |
 */
/** Thu Oct 1 2026, 10 AM in Los Angeles (Swift `MockFixtures.anchorNow`). */
export const FIXTURE_ANCHOR_NOW = new Date("2026-10-01T17:00:00.000Z");

const DEFAULT_LATENCY_MS = 250;

export type MockSession = "signedIn" | "signedOut" | "expired" | "demo";
export type LaunchTab = "services" | "people" | "songs" | "search";
export type FeatureOverride = "all" | "none" | "people" | "songs";

export type AccessOverride = "scheduler" | "viewer";

export interface LaunchOptions {
  readonly mock: boolean;
  readonly mockSession: MockSession;
  readonly mockLatencyMs: number;
  readonly features: FeatureOverride | null;
  readonly access: AccessOverride | null;
  readonly fixedNow: boolean;
  readonly route: string | null;
  readonly serviceTypeId: string | null;
  readonly tab: LaunchTab | null;
  readonly offlineAfterSeconds: number | null;
  readonly planEditAfterSeconds: number | null;
  readonly showsGallery: boolean;
}

export const noLaunchOptions: LaunchOptions = {
  mock: false,
  mockSession: "signedIn",
  mockLatencyMs: DEFAULT_LATENCY_MS,
  features: null,
  access: null,
  fixedNow: false,
  route: null,
  serviceTypeId: null,
  tab: null,
  offlineAfterSeconds: null,
  planEditAfterSeconds: null,
  showsGallery: false,
};

/** A launch argument's value as written, or null when it was not passed. */
export type ArgumentReader = (key: string) => string | null;

const readString = (read: ArgumentReader, key: string): string | null => {
  const value = read(key);
  return value === "" ? null : value;
};

/** `NSUserDefaults` booleans: `YES`, `true`, or `1`. */
const readFlag = (read: ArgumentReader, key: string): boolean => {
  const value = readString(read, key)?.toLowerCase();
  return value === "yes" || value === "true" || value === "1";
};

const pick = <Value extends string>(
  value: string | null,
  allowed: readonly Value[]
): Value | null => allowed.find((candidate) => candidate === value) ?? null;

/** Whole or part seconds, never negative; null when the argument was not passed. */
const readSeconds = (read: ArgumentReader, key: string): number | null => {
  const value = readString(read, key);
  return value === null ? null : Math.max(0, Number(value) || 0);
};

/** The options `read` describes (separate from `Settings` so tests pass plain values). */
export const parseLaunchOptions = (read: ArgumentReader): LaunchOptions => {
  const latency = Number(readString(read, "PCOBMockLatency"));
  return {
    mock: readFlag(read, "PCOBMock"),
    mockSession:
      pick(readString(read, "PCOBMockSession"), [
        "signedIn",
        "signedOut",
        "expired",
        "demo",
      ] as const) ?? "signedIn",
    mockLatencyMs:
      Number.isFinite(latency) && readString(read, "PCOBMockLatency") !== null
        ? Math.max(0, latency)
        : DEFAULT_LATENCY_MS,
    features: pick(readString(read, "PCOBFeatures"), [
      "all",
      "none",
      "people",
      "songs",
    ] as const),
    access: pick(readString(read, "PCOBAccess"), [
      "scheduler",
      "viewer",
    ] as const),
    fixedNow: readFlag(read, "PCOBFixedNow"),
    route: readString(read, "PCOBRoute"),
    serviceTypeId: readString(read, "PCOBServiceType"),
    tab: pick(readString(read, "PCOBTab"), [
      "services",
      "people",
      "songs",
      "search",
    ] as const),
    offlineAfterSeconds: readSeconds(read, "PCOBOfflineAfter"),
    planEditAfterSeconds: readSeconds(read, "PCOBPlanEditAfter"),
    showsGallery: readFlag(read, "PCOBGallery"),
  };
};

import type { ExpoConfig } from "expo/config";

type PrivacyManifest = NonNullable<
  NonNullable<ExpoConfig["ios"]>["privacyManifests"]
>;

const APP_FUNCTIONALITY = "NSPrivacyCollectedDataTypePurposeAppFunctionality";
const ANALYTICS = "NSPrivacyCollectedDataTypePurposeAnalytics";

/** Everything collected is tied to the signed-in account, and nothing is used for tracking. */
const collected = (type: string, purposes: string[]) => ({
  NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
  NSPrivacyCollectedDataTypeLinked: true,
  NSPrivacyCollectedDataTypeTracking: false,
  NSPrivacyCollectedDataTypePurposes: purposes,
});

/**
 * What the app and its API collect, for `PrivacyInfo.xcprivacy`. Keep it in step with the App
 * Privacy answers in App Store Connect (docs/app-store.md) and pcobooster.com/privacy. React
 * Native adds the required-reason API entries from every pod when CocoaPods installs.
 */
export const privacyManifest: PrivacyManifest = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  NSPrivacyCollectedDataTypes: [
    collected("Name", [APP_FUNCTIONALITY, ANALYTICS]),
    collected("EmailAddress", [APP_FUNCTIONALITY, ANALYTICS]),
    collected("UserID", [APP_FUNCTIONALITY, ANALYTICS]),
    collected("CustomerSupport", [APP_FUNCTIONALITY]),
    collected("OtherUserContent", [APP_FUNCTIONALITY]),
    collected("ProductInteraction", [APP_FUNCTIONALITY, ANALYTICS]),
    collected("CrashData", [APP_FUNCTIONALITY]),
    collected("OtherDiagnosticData", [APP_FUNCTIONALITY]),
  ],
};

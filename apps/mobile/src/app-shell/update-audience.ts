import {
  AUDIENCE_PARAM,
  TESTERS_AUDIENCE,
} from "@pcobooster/contracts/mobile-updates";
import type { AppleAppStoreEnvironment } from "expo-application";

export interface UpdateAudienceDevice {
  readonly environment: () => Promise<AppleAppStoreEnvironment>;
  readonly setParam: (key: string, value: string | null) => Promise<void>;
}

/**
 * Tells later update checks whether this is a TestFlight install, which gets updates before
 * everyone else. The phone remembers the answer, so an unknown environment (offline before
 * StoreKit has cached one) leaves it alone. A failure only means updates arrive with everyone's.
 */
export const nameUpdateAudience = async (
  device: UpdateAudienceDevice
): Promise<void> => {
  try {
    const environment = await device.environment();
    if (environment !== null) {
      await device.setParam(
        AUDIENCE_PARAM,
        environment === "sandbox" ? TESTERS_AUDIENCE : null
      );
    }
  } catch {
    /* The next launch tries again. */
  }
};

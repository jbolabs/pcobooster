import { useHydrated, useLocation, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { createContext, use, useCallback, useMemo, useState } from "react";

import { useAccessReview } from "@/components/access/access-review";
import { GuidedTour } from "@/components/onboarding/guided-tour";
import { LaunchOverlay } from "@/components/onboarding/launch-overlay";
import { useSidebar } from "@/components/ui/sidebar";
import { useAccountsQuery } from "@/hooks/use-account-panel";
import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { usePlanningCenterAccess } from "@/hooks/use-planning-center-access";
import { presentationMode } from "@/lib/build-settings";
import {
  DEMO_ONBOARDING_ACCOUNT,
  ONBOARDING_PROGRESS_KEY,
  hasSeenGuide,
  recordGuideSeen,
} from "@/lib/onboarding";
import {
  plannerWelcome,
  plansAnyService,
  volunteerWelcome,
} from "@/lib/welcome-steps";

interface OnboardingContextValue {
  /** Shows the welcome on Services again, from the account menu. */
  readonly startWelcome: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue>({
  startWelcome: () => {
    // Outside the app shell there is nothing to point at.
  },
});

export const useOnboarding = (): OnboardingContextValue =>
  use(OnboardingContext);

/**
 * Whose progress the welcome records, and whether it may open now: never before the page
 * hydrates or during presentation mode (screenshots and projector demos), and not before the
 * person's access is known. `null` until the account is known.
 */
const useWelcomeAccount = (): {
  account: string;
  demo: boolean;
  /** Access has settled, so whatever the app first loads has arrived. */
  settled: boolean;
  /** The welcome may open now. */
  ready: boolean;
} | null => {
  const hydrated = useHydrated();
  const { data: accounts } = useAccountsQuery();
  const { accessSettled, noServicesAccess } = useAccessReview();
  const demo = accounts?.demo === true;
  const account = demo
    ? DEMO_ONBOARDING_ACCOUNT
    : (accounts?.selectedAccountId ?? null);
  if (!hydrated || presentationMode || account === null) {
    return null;
  }
  return {
    account,
    demo,
    settled: accessSettled,
    ready: accessSettled && !noServicesAccess,
  };
};

/**
 * The launch overlay before an account's first welcome. It is decided once, when the
 * account is known: it shows only if the app is still getting ready then, so it never
 * covers an app that has nothing left to load.
 */
type LaunchState = "undecided" | "showing" | "done";

const useFirstVisitLaunch = (
  welcomeAccount: ReturnType<typeof useWelcomeAccount>,
  firstVisit: boolean
) => {
  const [launch, setLaunch] = useState<LaunchState>("undecided");
  if (launch === "undecided" && welcomeAccount !== null) {
    setLaunch(firstVisit && !welcomeAccount.settled ? "showing" : "done");
  }
  const finishLaunch = useCallback(() => {
    setLaunch("done");
  }, []);
  return { launch, finishLaunch };
};

/** Someone who plans and someone who only serves are pointed at different things. */
const Welcome = ({ onFinish }: { onFinish: () => void }) => {
  const { snapshot, demo } = usePlanningCenterAccess();
  const plans = demo || snapshot === null || plansAnyService(snapshot);
  return (
    <GuidedTour
      steps={plans ? plannerWelcome : volunteerWelcome}
      onFinish={onFinish}
    />
  );
};

/**
 * The welcome for the signed-in app, once per account, the first time it opens Services: a link
 * straight to a plan or a request isn't interrupted. While that first visit loads, the launch
 * overlay covers it. It sits inside the sidebar provider so it can open the sidebar it points at.
 */
export const OnboardingProvider = ({ children }: { children: ReactNode }) => {
  const welcomeAccount = useWelcomeAccount();
  const [progressRaw, setProgressRaw] = useBrowserStorage(
    ONBOARDING_PROGRESS_KEY
  );
  const onServices = useLocation({
    select: ({ pathname }) => pathname === "/services",
  });
  const unseen =
    welcomeAccount !== null &&
    !hasSeenGuide(progressRaw, welcomeAccount.account, "welcome");
  const { launch, finishLaunch } = useFirstVisitLaunch(
    welcomeAccount,
    unseen && onServices
  );
  const [requested, setRequested] = useState(false);
  const navigate = useNavigate();
  const { isMobile, setOpen: setSidebarOpen } = useSidebar();
  const account = welcomeAccount?.account ?? null;
  const showing =
    onServices &&
    welcomeAccount?.ready === true &&
    launch === "done" &&
    (requested || unseen);

  const startWelcome = useCallback(() => {
    if (!isMobile) {
      setSidebarOpen(true);
    }
    void navigate({ to: "/services" });
    setRequested(true);
  }, [isMobile, navigate, setSidebarOpen]);

  const finishWelcome = useCallback(() => {
    setRequested(false);
    if (account !== null) {
      setProgressRaw(recordGuideSeen(progressRaw, account, "welcome"));
    }
  }, [account, progressRaw, setProgressRaw]);

  const value = useMemo(() => ({ startWelcome }), [startWelcome]);

  return (
    <OnboardingContext value={value}>
      {children}
      {launch === "showing" ? (
        <LaunchOverlay
          ready={welcomeAccount?.settled === true}
          onLaunched={finishLaunch}
        />
      ) : null}
      {showing ? <Welcome onFinish={finishWelcome} /> : null}
    </OnboardingContext>
  );
};

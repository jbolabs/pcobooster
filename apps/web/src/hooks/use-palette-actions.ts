import {
  ComputerIcon,
  HelpCircleIcon,
  KeyboardIcon,
  LiveStreaming01Icon,
  Logout01Icon,
  Moon02Icon,
  ShieldUserIcon,
  SidebarLeftIcon,
  Sun01Icon,
  UserSwitchIcon,
  Calendar04Icon,
  CalendarUserIcon,
  MusicNote03Icon,
  UsersIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";

import { useAccessReview } from "@/components/access/access-review";
import { useCommandPalette } from "@/components/command-palette/command-palette-context";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import { planViewIcons } from "@/components/plan-view-icons";
import { useTheme } from "@/components/theme-provider";
import { useSidebar } from "@/components/ui/sidebar";
import { signOutLabel, useAccountPanel } from "@/hooks/use-account-panel";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { usePlanRoute } from "@/hooks/use-plan-route";
import { useEnabledPlanViews } from "@/hooks/use-plan-views";
import {
  PLAN_VIEW_HOTKEYS,
  SECTION_HOTKEYS,
  SHORTCUTS_PALETTE_HOTKEY,
  SIDEBAR_TOGGLE_HOTKEY,
} from "@/lib/app-hotkeys";
import { getPlanViewLabel, phonePlanViews, planViews } from "@/lib/app-routes";
import type { ThemePreference } from "@/lib/theme";

export interface PaletteAction {
  readonly id: string;
  readonly label: string;
  readonly keywords: string;
  readonly icon: IconSvgElement;
  readonly binding?: RegisterableHotkey;
  readonly run: () => void;
}

export interface PlanViewAction extends PaletteAction {
  /** The view on screen now. */
  readonly current: boolean;
}

/** The open plan's views. */
export const usePlanViewActions = (): readonly PlanViewAction[] => {
  const navigate = useNavigate();
  const planRoute = usePlanRoute();
  const { isMobile } = useSidebar();
  const views = useEnabledPlanViews(isMobile ? phonePlanViews : planViews);
  if (planRoute === null) {
    return [];
  }
  const { serviceTypeId, planId } = planRoute;
  const actions = views.map((view, index): PlanViewAction => ({
    id: `view:${view}`,
    label: getPlanViewLabel(view),
    keywords: "this plan view",
    icon: planViewIcons[view],
    binding: isMobile ? undefined : PLAN_VIEW_HOTKEYS[index],
    current: view === planRoute.view,
    run: () => {
      void navigate({
        to: "/services/$serviceTypeId/plans/$planId/$view",
        params: { serviceTypeId, planId, view },
        // Keeps the selected slot across views.
        search: true,
      });
    },
  }));
  return [
    ...actions,
    {
      id: "view:live",
      label: "Follow live",
      keywords: "this plan sunday now next countdown services live",
      icon: LiveStreaming01Icon,
      current: false,
      run: () => {
        void navigate({
          to: "/services/$serviceTypeId/plans/$planId/live",
          params: { serviceTypeId, planId },
        });
      },
    },
  ];
};

/** The app's sections this account can open. */
export const useSectionActions = (): readonly PaletteAction[] => {
  const navigate = useNavigate();
  const peopleEnabled = useFeatureEnabled("people");
  const songsEnabled = useFeatureEnabled("chordCharts");
  // A demo visitor has no schedule of their own.
  const { demo } = useAccountPanel();
  const actions: PaletteAction[] = [
    {
      id: "go:services",
      label: "Services",
      keywords: "go to plans home",
      icon: Calendar04Icon,
      binding: SECTION_HOTKEYS.services,
      run: () => {
        void navigate({ to: "/services" });
      },
    },
  ];
  if (!demo) {
    actions.push({
      id: "go:my-schedule",
      label: "My schedule",
      keywords: "go to requests accept decline block out dates blockout",
      icon: CalendarUserIcon,
      run: () => {
        void navigate({ to: "/my-schedule" });
      },
    });
  }
  if (peopleEnabled) {
    actions.push({
      id: "go:people",
      label: "People",
      keywords: "go to teams",
      icon: UsersIcon,
      binding: SECTION_HOTKEYS.people,
      run: () => {
        void navigate({ to: "/people" });
      },
    });
  }
  if (songsEnabled) {
    actions.push({
      id: "go:songs",
      label: "Songs",
      keywords: "go to library",
      icon: MusicNote03Icon,
      binding: SECTION_HOTKEYS.songs,
      run: () => {
        void navigate({ to: "/songs" });
      },
    });
  }
  return actions;
};

const themeActions = [
  { value: "light", label: "Use light theme", icon: Sun01Icon },
  { value: "dark", label: "Use dark theme", icon: Moon02Icon },
  { value: "system", label: "Use system theme", icon: ComputerIcon },
] as const satisfies readonly {
  value: ThemePreference;
  label: string;
  icon: IconSvgElement;
}[];

/** Settings and account actions; they appear once someone types for them. */
export const useSettingActions = (): readonly PaletteAction[] => {
  const { theme, setTheme } = useTheme();
  const { toggleSidebar, isMobile } = useSidebar();
  const { openShortcuts } = useCommandPalette();
  const { openReview } = useAccessReview();
  const { openWelcome } = useOnboarding();
  const { demo, isSigningOut, signOut, switchAccount } = useAccountPanel();

  const actions: PaletteAction[] = themeActions.flatMap(
    ({ value, label, icon }) =>
      value === theme
        ? []
        : [
            {
              id: `theme:${value}`,
              label,
              keywords: "appearance mode",
              icon,
              run: () => {
                setTheme(value);
              },
            },
          ]
  );
  if (!isMobile) {
    actions.push(
      {
        id: "sidebar",
        label: "Toggle sidebar",
        keywords: "hide show menu",
        icon: SidebarLeftIcon,
        binding: SIDEBAR_TOGGLE_HOTKEY,
        run: toggleSidebar,
      },
      {
        id: "shortcuts",
        label: "Keyboard shortcuts",
        keywords: "keys help hotkeys",
        icon: KeyboardIcon,
        binding: SHORTCUTS_PALETTE_HOTKEY,
        run: openShortcuts,
      }
    );
  }
  actions.push({
    id: "welcome",
    label: "Getting started",
    keywords: "help guide tour",
    icon: HelpCircleIcon,
    run: openWelcome,
  });
  if (!demo) {
    actions.push(
      {
        id: "access",
        label: "Your access",
        keywords: "permissions",
        icon: ShieldUserIcon,
        run: openReview,
      },
      {
        id: "switch-account",
        label: "Switch account",
        keywords: "organization church",
        icon: UserSwitchIcon,
        run: () => {
          void switchAccount();
        },
      }
    );
  }
  actions.push({
    id: "sign-out",
    label: signOutLabel(demo, isSigningOut),
    keywords: "log out",
    icon: Logout01Icon,
    run: () => {
      void signOut();
    },
  });
  return actions;
};

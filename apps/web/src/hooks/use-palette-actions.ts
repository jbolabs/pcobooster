import {
  Calendar,
  CalendarDays,
  CalendarPlus,
  CalendarUser,
  CircleHelp,
  Computer,
  ComputerKeyboard,
  Live,
  LogOut,
  Moon,
  Music,
  PanelLeft,
  ShieldUser,
  Sun,
  UserSwitch,
  Users,
} from "@pcobooster/ui/icons";
import type { Icon } from "@pcobooster/ui/icons";
import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { useAccessReview } from "@/components/access/access-review";
import { useCommandPalette } from "@/components/command-palette/command-palette-context";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import { planViewIcons } from "@/components/plan-view-icons";
import { useTheme } from "@/components/theme-provider";
import { useSidebar } from "@/components/ui/sidebar";
import { signOutLabel, useAccountPanel } from "@/hooks/use-account-panel";
import { usePlanRoute } from "@/hooks/use-plan-route";
import { useEnabledPlanViews } from "@/hooks/use-plan-views";
import {
  useEditableServiceTypes,
  useLeadsTeams,
  useSectionAccess,
} from "@/hooks/use-planning-center-access";
import { loadServiceTypes, useServiceTypes } from "@/hooks/use-service-types";
import {
  PLAN_VIEW_HOTKEYS,
  SECTION_HOTKEYS,
  SHORTCUTS_PALETTE_HOTKEY,
  SIDEBAR_TOGGLE_HOTKEY,
} from "@/lib/app-hotkeys";
import { getPlanViewLabel, planViews, planViewTab } from "@/lib/app-routes";
import { readBrowserStorage } from "@/lib/browser-storage";
import {
  defaultServiceTypeId,
  readStoredServiceTypeIds,
  SERVICE_TYPE_FILTER_STORAGE_KEY,
} from "@/lib/service-plan-selection";
import type { SongsView } from "@/lib/songs-view";
import type { ThemePreference } from "@/lib/theme";

export interface PaletteAction {
  readonly id: string;
  readonly label: string;
  readonly keywords: string;
  readonly icon: Icon;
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
  const views = useEnabledPlanViews(planViews);
  if (planRoute === null) {
    return [];
  }
  const { serviceTypeId, planId } = planRoute;
  const actions = views.map((view, index): PlanViewAction => ({
    id: `view:${view}`,
    label: getPlanViewLabel(view),
    keywords: view === "brief" ? "this plan view print" : "this plan view",
    icon: planViewIcons[view],
    binding: isMobile ? undefined : PLAN_VIEW_HOTKEYS[index],
    current: view === planViewTab(planRoute.view),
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
      icon: Live,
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
  const queryClient = useQueryClient();
  const planRoute = usePlanRoute();
  const { people: peopleEnabled, songs: songsEnabled } = useSectionAccess();
  // A demo visitor has no schedule of their own.
  const { demo } = useAccountPanel();
  const leadsTeams = useLeadsTeams();
  // Looked up when asked for, so pages that need no service types don't load them for a key.
  const openWeeks = async () => {
    const serviceTypes = await loadServiceTypes(queryClient).catch(() => []);
    const serviceTypeId = defaultServiceTypeId(
      serviceTypes,
      readStoredServiceTypeIds(
        readBrowserStorage(SERVICE_TYPE_FILTER_STORAGE_KEY)
      ),
      planRoute?.serviceTypeId
    );
    // Services says why there are none to show.
    await navigate(
      serviceTypeId === undefined
        ? { to: "/services" }
        : { to: "/services/$serviceTypeId", params: { serviceTypeId } }
    );
  };
  const actions: PaletteAction[] = [
    {
      id: "go:services",
      label: "Services",
      keywords: "go to plans home",
      icon: Calendar,
      binding: SECTION_HOTKEYS.services,
      run: () => {
        void navigate({ to: "/services" });
      },
    },
    {
      id: "go:weeks",
      label: "Weeks",
      keywords: "go to grid schedule side by side",
      icon: CalendarDays,
      binding: SECTION_HOTKEYS.weeks,
      run: () => {
        void openWeeks();
      },
    },
  ];
  if (leadsTeams) {
    actions.push({
      id: "go:led-teams-weeks",
      label: "Weeks for teams I lead",
      keywords: "go to my teams grid schedule side by side all services",
      icon: CalendarDays,
      run: () => {
        void navigate({ to: "/services/teams-i-lead" });
      },
    });
  }
  if (!demo) {
    actions.push({
      id: "go:my-schedule",
      label: "My schedule",
      keywords: "go to requests accept decline block out dates blockout",
      icon: CalendarUser,
      binding: SECTION_HOTKEYS.mySchedule,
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
      icon: Users,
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
      icon: Music,
      binding: SECTION_HOTKEYS.songs,
      run: () => {
        void navigate({ to: "/songs" });
      },
    });
  }
  return actions;
};

/** The Songs page's other views; they appear once someone types for them. */
export const useSongViewActions = (): readonly PaletteAction[] => {
  const navigate = useNavigate();
  const { songs: songsEnabled } = useSectionAccess();
  const open = (view: SongsView) => () => {
    void navigate({ to: "/songs", search: { view } });
  };
  return songsEnabled
    ? [
        {
          id: "go:sets",
          label: "Sets",
          keywords: "go to songs setlists recent coming up",
          icon: Music,
          run: open("sets"),
        },
        {
          id: "go:rotation",
          label: "Song rotation",
          keywords: "go to songs how often played overused",
          icon: Music,
          run: open("rotation"),
        },
      ]
    : [];
};

/** What this account can add; the palette lists these once someone types for them. */
export const useCreateActions = (): readonly PaletteAction[] => {
  const { openNewPlan } = useCommandPalette();
  const { data: serviceTypes } = useServiceTypes();
  const editable = useEditableServiceTypes(serviceTypes ?? []);
  return editable.length === 0
    ? []
    : [
        {
          id: "new-plan",
          label: "New plan",
          keywords: "create add plans service",
          icon: CalendarPlus,
          run: openNewPlan,
        },
      ];
};

const themeActions = [
  { value: "light", label: "Use light theme", icon: Sun },
  { value: "dark", label: "Use dark theme", icon: Moon },
  { value: "system", label: "Use system theme", icon: Computer },
] as const satisfies readonly {
  value: ThemePreference;
  label: string;
  icon: Icon;
}[];

/** Settings and account actions; they appear once someone types for them. */
export const useSettingActions = (): readonly PaletteAction[] => {
  const { theme, setTheme } = useTheme();
  const { toggleSidebar, isMobile } = useSidebar();
  const { openShortcuts } = useCommandPalette();
  const { openReview } = useAccessReview();
  const { startWelcome } = useOnboarding();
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
        icon: PanelLeft,
        binding: SIDEBAR_TOGGLE_HOTKEY,
        run: toggleSidebar,
      },
      {
        id: "shortcuts",
        label: "Keyboard shortcuts",
        keywords: "keys help hotkeys",
        icon: ComputerKeyboard,
        binding: SHORTCUTS_PALETTE_HOTKEY,
        run: openShortcuts,
      }
    );
  }
  actions.push({
    id: "welcome",
    label: "Getting started",
    keywords: "help guide tour",
    icon: CircleHelp,
    run: startWelcome,
  });
  if (!demo) {
    actions.push(
      {
        id: "access",
        label: "Your access",
        keywords: "permissions",
        icon: ShieldUser,
        run: openReview,
      },
      {
        id: "switch-account",
        label: "Switch account",
        keywords: "organization church",
        icon: UserSwitch,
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
    icon: LogOut,
    run: () => {
      void signOut();
    },
  });
  return actions;
};

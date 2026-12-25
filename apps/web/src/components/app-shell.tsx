import {
  AiChat02Icon,
  ArrowDown01Icon,
  Calendar04Icon,
  CalendarUserIcon,
  HelpCircleIcon,
  ListMusicIcon,
  KeyboardIcon,
  LaptopIcon,
  Logout01Icon,
  UserSwitchIcon,
  Moon02Icon,
  MusicNote03Icon,
  Search01Icon,
  Settings02Icon,
  ShieldUserIcon,
  Sun01Icon,
  UsersIcon,
} from "@hugeicons/core-free-icons";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { PlanView } from "@pcobooster/planning-center-models/plan-overview";
import { Link, getRouteApi, useLocation } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

import { NoServicesAccess } from "@/components/access/access-notices";
import {
  AccessReviewProvider,
  useAccessReview,
} from "@/components/access/access-review";
import { useCommandPalette } from "@/components/command-palette/command-palette-context";
import { CommandPaletteProvider } from "@/components/command-palette/command-palette-provider";
import { HotkeyChord } from "@/components/hotkey-chord";
import { MobileHeader } from "@/components/mobile-menu";
import {
  OfflineStatus,
  WaitingChangesGuard,
} from "@/components/offline-status";
import {
  OnboardingProvider,
  useOnboarding,
} from "@/components/onboarding/onboarding-provider";
import { FocusKeeper, SkipToPage } from "@/components/page-shell";
import { ParentLink } from "@/components/parent-link";
import { planViewIcons } from "@/components/plan-view-icons";
import { SavesFieldOnLeave } from "@/components/saves-field-on-leave";
import { LeaderSearchProvider } from "@/components/schedule/leader-search-provider";
import { SidebarBrandMark } from "@/components/sidebar-brand-mark";
import { SidebarChromeTrigger } from "@/components/sidebar-chrome-trigger";
import { SidebarFeedback } from "@/components/sidebar-feedback";
import { SidebarNavIcon } from "@/components/sidebar-nav-icon";
import type { SidebarTabGroupItem } from "@/components/sidebar-tab-group";
import { SidebarTabGroup } from "@/components/sidebar-tab-group";
import { SidebarToggleHotkey } from "@/components/sidebar-toggle-hotkey";
import { useTheme } from "@/components/theme-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HoverLabel } from "@/components/ui/hover-card";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  signOutLabel,
  useAccountPanel,
  useAccountsQuery,
} from "@/hooks/use-account-panel";
import { useSongTitle } from "@/hooks/use-chord-chart-song";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { usePersonName } from "@/hooks/use-people-dashboard-person";
import { usePlanParent } from "@/hooks/use-plan-parent";
import { usePlanRoute } from "@/hooks/use-plan-route";
import { useEnabledPlanViews } from "@/hooks/use-plan-views";
import { useSectionAccess } from "@/hooks/use-planning-center-access";
import {
  COMMAND_PALETTE_HOTKEY,
  SHORTCUTS_PALETTE_HOTKEY,
} from "@/lib/app-hotkeys";
import type { DetailRoute } from "@/lib/app-routes";
import {
  getAppSection,
  getAppSectionLabel,
  getPlanViewLabel,
  parseDetailRoute,
  planViews,
  planViewTab,
} from "@/lib/app-routes";
import { presentationMode } from "@/lib/build-settings";
import { ReplayMask } from "@/lib/replay-mask";
import { cn } from "@/lib/utils";

const APP_CHROME_ROW = "flex h-12 shrink-0 items-center gap-2";
const APP_CHROME_HEADER_CLASS = cn(APP_CHROME_ROW, "px-2");

const themeOptions = [
  { value: "light", label: "Light", icon: Sun01Icon },
  { value: "dark", label: "Dark", icon: Moon02Icon },
  { value: "system", label: "System", icon: LaptopIcon },
] as const;

type ServicesSidebarKey = "services" | PlanView;

const AppInsetChromeHeader = ({ children }: { children: ReactNode }) => {
  const { open, isMobile } = useSidebar();
  const alignWithPageContent = open && !isMobile;

  return (
    <header
      className={cn(
        APP_CHROME_ROW,
        "border-border/50 border-b max-md:hidden",
        alignWithPageContent ? "px-3 sm:px-4" : "px-2"
      )}
    >
      {children}
    </header>
  );
};

const usePathname = (): string =>
  useLocation({ select: (location) => location.pathname });

const headerTabClass = (active: boolean) =>
  cn(
    "hover:bg-accent/60 relative flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm",
    active
      ? "text-foreground font-semibold"
      : "text-muted-foreground hover:text-foreground"
  );

const PlanViewTabs = () => {
  const planRoute = usePlanRoute();
  const views = useEnabledPlanViews(planViews);
  if (planRoute === null) {
    return null;
  }
  return (
    <nav
      aria-label="Plan views"
      className="flex min-w-0 items-center gap-0.5 overflow-x-auto overscroll-x-contain"
    >
      {views.map((view) => {
        const active = planViewTab(planRoute.view) === view;
        return (
          <Link
            key={view}
            to="/services/$serviceTypeId/plans/$planId/$view"
            params={{ ...planRoute, view }}
            search
            replace
            aria-current={active ? "page" : undefined}
            data-tour={`plan-view-${view}`}
            className={headerTabClass(active)}
          >
            {/* Beside the sidebar on a tablet, the tabs only fit without their icons. */}
            <SidebarNavIcon
              icon={planViewIcons[view]}
              className="size-4 @max-3xl:hidden"
            />
            {/* The hidden bold copy reserves the active width so tabs don't shift. */}
            <span className="grid grid-cols-[max-content]">
              <span
                aria-hidden
                className="invisible col-start-1 row-start-1 font-semibold"
              >
                {getPlanViewLabel(view)}
              </span>
              <span className="col-start-1 row-start-1 text-center">
                {getPlanViewLabel(view)}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
};

/** A detail page's breadcrumb: the person's name or the song's title once it is known. */
const DetailBreadcrumbLabel = ({ detail }: { detail: DetailRoute }) => {
  const personName = usePersonName(detail.personId);
  const songTitle = useSongTitle(detail.songId);
  return (
    <span className="block max-w-56 truncate">
      {personName === null ? (
        (songTitle ?? detail.label)
      ) : (
        <ReplayMask>{personName}</ReplayMask>
      )}
    </span>
  );
};

const AppTopBar = () => {
  const pathname = usePathname();
  const planRoute = usePlanRoute();
  const planParent = usePlanParent();
  const detail = parseDetailRoute(pathname);
  const section = getAppSection(pathname);

  if (planRoute !== null) {
    return (
      <div className="flex w-full min-w-0 items-center gap-1">
        <ParentLink to={planParent.to} className={headerTabClass(false)}>
          <ChevronLeft className="size-4" aria-hidden />
          <span>{planParent.label}</span>
        </ParentLink>
        <span aria-hidden className="bg-border mx-1 h-4 w-px shrink-0" />
        <PlanViewTabs />
      </div>
    );
  }
  if (section === null) {
    return null;
  }

  return (
    <div className="flex w-full min-w-0 items-center gap-2 sm:gap-3">
      <Breadcrumb className="shrink-0">
        <BreadcrumbList>
          {detail ? (
            <>
              <BreadcrumbItem>
                <BreadcrumbLink render={<ParentLink to={detail.parentHref} />}>
                  {detail.parentLabel}
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              {detail.songSubpage === null ? (
                <BreadcrumbItem>
                  <BreadcrumbPage>
                    <DetailBreadcrumbLabel detail={detail} />
                  </BreadcrumbPage>
                </BreadcrumbItem>
              ) : (
                <>
                  <BreadcrumbItem>
                    <BreadcrumbLink
                      render={
                        <Link
                          to="/songs/$songId"
                          params={{ songId: detail.songSubpage.songId }}
                          search={(previous) => previous}
                          activeOptions={{ exact: true }}
                        />
                      }
                    >
                      <DetailBreadcrumbLabel detail={detail} />
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{detail.songSubpage.label}</BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              )}
            </>
          ) : (
            <BreadcrumbItem>
              <BreadcrumbPage>{getAppSectionLabel(section)}</BreadcrumbPage>
            </BreadcrumbItem>
          )}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
};

const SidebarAccountPanel = ({
  onOpenShortcuts,
}: {
  onOpenShortcuts: () => void;
}) => {
  const { setTheme, theme } = useTheme();
  const currentTheme =
    themeOptions.find((option) => option.value === theme) ?? themeOptions[2];
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const { openReview, restricted } = useAccessReview();
  const { openWelcome, startPlanTour } = useOnboarding();
  const planRoute = usePlanRoute();
  const assistantEnabled = useFeatureEnabled("assistant");
  const {
    data,
    demo,
    summary,
    panelError,
    isSigningOut,
    signOut,
    switchAccount,
  } = useAccountPanel();

  return (
    <SidebarMenu>
      <SidebarMenuItem data-tour="account-menu">
        <DropdownMenu
          open={accountMenuOpen}
          onOpenChange={(open) => {
            setAccountMenuOpen(open);
          }}
        >
          <DropdownMenuTrigger render={<SidebarMenuButton />}>
            {summary === null ? (
              <>
                <Skeleton variant="round" className="size-6 shrink-0" />
                <span className="sr-only">Account</span>
                <Skeleton variant="text" className="h-4 flex-1" />
              </>
            ) : (
              <>
                <Avatar size="sm">
                  {isNonEmptyString(summary.image) ? (
                    <AvatarImage src={summary.image} alt="" />
                  ) : null}
                  {summary.avatarName === null ? null : (
                    <AvatarFallback>
                      {getInitials(summary.avatarName)}
                    </AvatarFallback>
                  )}
                </Avatar>
                <span className="flex-1 truncate text-left text-sm font-medium">
                  {summary.organizationName ?? summary.avatarName}
                </span>
              </>
            )}
            <SidebarNavIcon
              icon={ArrowDown01Icon}
              className={cn(
                "text-muted-foreground ml-auto size-3.5 transition-transform group-data-[collapsible=icon]:hidden",
                accountMenuOpen ? "rotate-180" : null
              )}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="bottom"
            align="start"
            className="z-[80] w-[var(--radix-dropdown-menu-trigger-width)] max-w-none min-w-[14rem]"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="cursor-default">
                {data === null ? (
                  <>
                    <Skeleton variant="text" className="h-4 w-32" />
                    <Skeleton variant="text" className="mt-1.5 h-3 w-40" />
                  </>
                ) : (
                  <>
                    <ReplayMask className="text-foreground block truncate text-sm font-semibold">
                      {data.session.name}
                    </ReplayMask>
                    {demo ? (
                      <span className="text-muted-foreground mt-1 block truncate text-xs">
                        Read-only demo
                      </span>
                    ) : (
                      <ReplayMask className="text-muted-foreground mt-1 block truncate text-xs">
                        {data.session.email}
                      </ReplayMask>
                    )}
                  </>
                )}
              </DropdownMenuLabel>
            </DropdownMenuGroup>

            <DropdownMenuSeparator inset />

            <DropdownMenuGroup>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <SidebarNavIcon
                    icon={currentTheme.icon}
                    className="text-muted-foreground"
                  />
                  <span className="flex-1">Theme</span>
                  <span className="text-muted-foreground font-normal">
                    {currentTheme.label}
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={currentTheme.value}
                    onValueChange={setTheme}
                  >
                    {themeOptions.map((option) => (
                      <DropdownMenuRadioItem
                        key={option.value}
                        value={option.value}
                      >
                        <SidebarNavIcon
                          icon={option.icon}
                          className="text-muted-foreground"
                        />
                        {option.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuGroup>

            <DropdownMenuSeparator inset />

            {demo ? null : (
              <DropdownMenuItem
                onSelect={() => {
                  openReview();
                }}
              >
                <SidebarNavIcon
                  icon={ShieldUserIcon}
                  className="text-muted-foreground"
                />
                <span className="flex-1">Your access</span>
                {restricted ? (
                  <span className="text-status-scheduled ml-2 text-xs">
                    Limited
                  </span>
                ) : null}
              </DropdownMenuItem>
            )}

            {assistantEnabled && !demo ? (
              <DropdownMenuItem render={<Link to="/connect" />}>
                <SidebarNavIcon
                  icon={AiChat02Icon}
                  className="text-muted-foreground"
                />
                <span className="flex-1">AI assistants</span>
              </DropdownMenuItem>
            ) : null}

            <DropdownMenuItem
              onSelect={() => {
                openWelcome();
              }}
            >
              <SidebarNavIcon
                icon={HelpCircleIcon}
                className="text-muted-foreground"
              />
              <span className="flex-1">Getting started</span>
            </DropdownMenuItem>

            {planRoute === null ? null : (
              <DropdownMenuItem
                onSelect={() => {
                  startPlanTour();
                }}
              >
                <SidebarNavIcon
                  icon={ListMusicIcon}
                  className="text-muted-foreground"
                />
                <span className="flex-1">Tour this plan</span>
              </DropdownMenuItem>
            )}

            <DropdownMenuItem
              onSelect={() => {
                onOpenShortcuts();
              }}
            >
              <SidebarNavIcon
                icon={KeyboardIcon}
                className="text-muted-foreground"
              />
              <span className="flex-1">Keyboard shortcuts</span>
              <HotkeyChord
                id="acct-menu-shortcuts"
                binding={SHORTCUTS_PALETTE_HOTKEY}
                className="ml-2 shrink-0"
              />
            </DropdownMenuItem>

            {panelError ? (
              <p className="text-destructive mx-2 my-1.5 text-xs leading-snug">
                {panelError}
              </p>
            ) : null}

            <DropdownMenuSeparator inset />

            {demo ? null : (
              <DropdownMenuItem
                disabled={isSigningOut}
                onSelect={() => {
                  void switchAccount();
                }}
              >
                <SidebarNavIcon icon={UserSwitchIcon} />
                Switch account
              </DropdownMenuItem>
            )}

            <DropdownMenuItem
              variant="destructive"
              disabled={isSigningOut}
              onSelect={() => {
                void signOut();
              }}
            >
              {isSigningOut ? (
                <Spinner />
              ) : (
                <SidebarNavIcon icon={Logout01Icon} />
              )}
              {signOutLabel(demo, isSigningOut)}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
};

const servicesRootItem: SidebarTabGroupItem<ServicesSidebarKey> = {
  key: "services",
  label: "Services",
  link: <Link to="/services" />,
  icon: Calendar04Icon,
};

const ServicesSidebarMenuItem = () => {
  const pathname = usePathname();
  const planRoute = usePlanRoute();
  const views = useEnabledPlanViews(planViews);
  const servicesViewItems: SidebarTabGroupItem<ServicesSidebarKey>[] =
    planRoute === null
      ? [servicesRootItem]
      : [
          servicesRootItem,
          ...views.map((view) => ({
            key: view,
            label: getPlanViewLabel(view),
            // Keeps the selected slot across views.
            link: (
              <Link
                to="/services/$serviceTypeId/plans/$planId/$view"
                params={{ ...planRoute, view }}
                search
              />
            ),
            icon: planViewIcons[view],
          })),
        ];
  let servicesActiveKey: ServicesSidebarKey | null = null;
  if (planRoute !== null) {
    servicesActiveKey = planViewTab(planRoute.view);
  } else if (getAppSection(pathname) === "services") {
    servicesActiveKey = "services";
  }

  return (
    <SidebarTabGroup
      activeKey={servicesActiveKey}
      fallbackItem={servicesRootItem}
      isGrouped={planRoute !== null}
      items={servicesViewItems}
    />
  );
};

const useNavFeatures = () => {
  const { people, songs } = useSectionAccess();
  return {
    // A demo visitor is not a person in the demo church, so they have no schedule.
    myScheduleNavEnabled: useAccountsQuery().data?.demo !== true,
    peopleNavEnabled: people,
    songsNavEnabled: songs,
  };
};

const AppSidebar = ({
  myScheduleNavEnabled,
  peopleNavEnabled,
  songsNavEnabled,
}: {
  myScheduleNavEnabled: boolean;
  peopleNavEnabled: boolean;
  songsNavEnabled: boolean;
}) => {
  const pathname = usePathname();
  const { openPalette, openShortcuts } = useCommandPalette();

  return (
    <Sidebar variant="inset" collapsible="offcanvas">
      <SidebarHeader size="chrome">
        <div className={APP_CHROME_HEADER_CLASS}>
          <SidebarChromeTrigger when="sidebar" />
          <SidebarBrandMark />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  type="button"
                  tooltip="Search"
                  onClick={openPalette}
                >
                  <SidebarNavIcon icon={Search01Icon} />
                  <span className="flex-1">Search</span>
                  <HotkeyChord
                    id="sidebar-search"
                    binding={COMMAND_PALETTE_HOTKEY}
                    className="pointer-coarse:hidden"
                  />
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem data-tour="nav-services">
                <ServicesSidebarMenuItem />
              </SidebarMenuItem>
              {myScheduleNavEnabled ? (
                <SidebarMenuItem data-tour="nav-my-schedule">
                  <SidebarMenuButton
                    render={<Link to="/my-schedule" />}
                    isActive={pathname.startsWith("/my-schedule")}
                    tooltip="My schedule"
                  >
                    <SidebarNavIcon icon={CalendarUserIcon} />
                    <span>My schedule</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
              {peopleNavEnabled ? (
                <SidebarMenuItem data-tour="nav-people">
                  <SidebarMenuButton
                    render={<Link to="/people" />}
                    isActive={pathname.startsWith("/people")}
                    tooltip="People"
                  >
                    <SidebarNavIcon icon={UsersIcon} />
                    <span>People</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
              {songsNavEnabled ? (
                <SidebarMenuItem data-tour="nav-songs">
                  <SidebarMenuButton
                    render={<Link to="/songs" />}
                    isActive={pathname.startsWith("/songs")}
                    tooltip="Songs"
                  >
                    <SidebarNavIcon icon={MusicNote03Icon} />
                    <span>Songs</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="border-sidebar-border/50 flex flex-col gap-2 border-t pt-2">
          <SidebarMenu>
            <SidebarFeedback />
            <SidebarMenuItem>
              <SidebarMenuButton
                type="button"
                tooltip="Shortcuts"
                onClick={openShortcuts}
              >
                <SidebarNavIcon icon={Settings02Icon} />
                <span>Shortcuts</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <SidebarAccountPanel onOpenShortcuts={openShortcuts} />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
};

/** Visitors on a demo link need to know why nothing they change sticks. */
const DemoBadge = () => {
  const { data } = useAccountsQuery();
  if (data?.demo !== true) {
    return null;
  }
  return (
    <HoverLabel
      label="Explore freely. Changes aren’t saved."
      side="bottom"
      align="end"
      sideOffset={8}
      trigger={<Badge variant="secondary" className="ml-auto" />}
    >
      Read-only demo
    </HoverLabel>
  );
};

const PresentationModeBadge = () => (
  <span className="bg-status-scheduled/10 text-status-scheduled ml-auto shrink-0 rounded-md px-2 py-1 text-xs font-medium">
    <span className="md:hidden">Presenting</span>
    <span className="max-md:hidden">Presentation mode</span>
  </span>
);

// A song's title can be longer than the header, and Search keeps its place beside it.
const mobileBackLinkClassName = cn(
  buttonVariants({ variant: "ghost", size: "lg" }),
  "-ml-2 min-w-0 shrink gap-0.5 pl-1.5 text-base"
);

/** Back to the section, or from a song's chart back to the song. */
const MobileBackLink = ({ detail }: { detail: DetailRoute }) => {
  const songTitle = useSongTitle(detail.songId);
  if (detail.songSubpage !== null) {
    return (
      <Link
        to="/songs/$songId"
        params={{ songId: detail.songSubpage.songId }}
        search={(previous) => previous}
        activeOptions={{ exact: true }}
        className={mobileBackLinkClassName}
      >
        <ChevronLeft className="size-5" aria-hidden />
        <span className="truncate">{songTitle ?? detail.label}</span>
      </Link>
    );
  }
  return (
    <ParentLink to={detail.parentHref} className={mobileBackLinkClassName}>
      <ChevronLeft className="size-5" aria-hidden />
      {detail.parentLabel}
    </ParentLink>
  );
};

/**
 * Phone header for sections and detail pages. Plan workspaces render their own
 * header with the plan title, so this stays out of the way there.
 */
const MobileChromeHeader = () => {
  const { openPalette } = useCommandPalette();
  const pathname = usePathname();
  const planRoute = usePlanRoute();
  if (planRoute !== null) {
    return null;
  }
  const detail = parseDetailRoute(pathname);

  return (
    <MobileHeader>
      {detail ? (
        <MobileBackLink detail={detail} />
      ) : (
        <p className="text-lg font-semibold tracking-tight">
          {getAppSectionLabel(getAppSection(pathname))}
        </p>
      )}
      <DemoBadge />
      {presentationMode ? <PresentationModeBadge /> : null}
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        aria-label="Search"
        className={cn(!presentationMode && "ml-auto")}
        onClick={openPalette}
      >
        <SidebarNavIcon icon={Search01Icon} />
      </Button>
    </MobileHeader>
  );
};

/** The page, unless the account can't open Services and every page would fail. */
const AppShellContent = ({ children }: { children: ReactNode }): ReactNode => {
  const { noServicesAccess } = useAccessReview();
  return noServicesAccess ? <NoServicesAccess /> : children;
};

const rootRoute = getRouteApi("__root__");

/** Navigation chrome around every signed-in product page. */
export const AppShell = ({ children }: { children: ReactNode }): ReactNode => {
  const { sidebarDefaultOpen } = rootRoute.useLoaderData();
  const { myScheduleNavEnabled, peopleNavEnabled, songsNavEnabled } =
    useNavFeatures();

  return (
    <AccessReviewProvider>
      <SidebarProvider
        defaultOpen={sidebarDefaultOpen}
        className="min-h-dvh md:h-dvh md:min-h-0 md:overflow-hidden"
      >
        <OnboardingProvider>
          <CommandPaletteProvider>
            <LeaderSearchProvider>
              <SkipToPage />
              <FocusKeeper />
              <WaitingChangesGuard />
              <SavesFieldOnLeave />
              <SidebarToggleHotkey />
              <AppSidebar
                myScheduleNavEnabled={myScheduleNavEnabled}
                peopleNavEnabled={peopleNavEnabled}
                songsNavEnabled={songsNavEnabled}
              />
              <SidebarInset className="@container md:min-h-0 md:overflow-hidden">
                <AppInsetChromeHeader>
                  <SidebarChromeTrigger when="inset" />
                  <AppTopBar />
                  <OfflineStatus className="ml-auto shrink-0" />
                  <DemoBadge />
                  {presentationMode ? <PresentationModeBadge /> : null}
                </AppInsetChromeHeader>
                <MobileChromeHeader />
                <div className="page-gutters flex flex-1 flex-col md:min-h-0">
                  <AppShellContent>{children}</AppShellContent>
                </div>
              </SidebarInset>
            </LeaderSearchProvider>
          </CommandPaletteProvider>
        </OnboardingProvider>
      </SidebarProvider>
    </AccessReviewProvider>
  );
};

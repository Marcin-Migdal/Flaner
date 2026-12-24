import { MFE_NAMES } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { useTheme } from "@flaner/shared/hooks";
import { type NavigationItem } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  LoadingFallback,
  NavIcon,
  Profile,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@flaner/ui-components";
import { Bell, ChevronDown, ChevronsUpDown, Globe, LogOut, Settings, SunMoon } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation, useNavigation } from "react-router";
import { loadMfeNavigation } from "../../mf";
import { NAV_ORDER } from "../../mfeRegistry";
import { NotificationsPopover } from "../notifications/NotificationsPopover";
import { NotificationsSheet } from "../notifications/NotificationsSheet";
import { useUpdateUserPreferencesMutation } from "../../hooks";
import { useNotificationCenter } from "../../hooks/useNotificationCenter";

const HOME_NAV_ITEM: NavigationItem = { path: "/", labelKey: "nav.home", icon: "home" };


/** Namespaces named by `ns:key` labels (e.g. `planning:nav.budget`), so the sidebar can load and render them. */
const getNavNamespaces = (items: NavigationItem[]): string[] => {
  const namespaces = new Set<string>();
  const visit = (list: NavigationItem[]) => {
    for (const item of list) {
      const separator = item.labelKey.indexOf(":");
      if (separator > 0) namespaces.add(item.labelKey.slice(0, separator));
      if (item.children) visit(item.children);
    }
  };
  visit(items);
  return [...namespaces];
};

/** Active when the path is the current page or one of its ancestors (`/` boundary, so `/a/b` doesn't match `/a/bc`). */
const isNavPathActive = (path: string, pathname: string) =>
  path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);

export function ShellLayout() {
  return (
    <SidebarProvider>
      <ShellLayoutContent />
    </SidebarProvider>
  );
}

function ShellLayoutContent() {
  const { isMobile, setOpenMobile, state } = useSidebar();
  // Icons only: every section's icons show, a line between sections
  const isRail = state === "collapsed" && !isMobile;
  const { user, signOutUser } = useAuth();
  const updatePreferences = useUpdateUserPreferencesMutation();
  const { t, i18n } = useTranslation("common");
  const { isDark, setTheme } = useTheme();
  const navigation = useNavigation();
  const location = useLocation();
  const isNavigating = navigation.state === "loading";
  // Held here, outside the menu: the phone menu unmounts when it closes, the notifications (and toasts) must not
  const notificationCenter = useNotificationCenter();

  const [navItems, setNavItems] = useState<NavigationItem[]>([HOME_NAV_ITEM]);
  const [isNavLoading, setIsNavLoading] = useState(true);

  // Folded sections show at once; the saved list (any device) applies until the user folds something here
  const [localCollapsed, setLocalCollapsed] = useState<string[] | null>(null);
  const collapsedSections = localCollapsed ?? user?.navCollapsed ?? [];

  useEffect(() => {
    async function loadNavigation() {
      setIsNavLoading(true);
      try {
        const names = NAV_ORDER;
        const results = await Promise.allSettled(names.map((name) => loadMfeNavigation(name)));
        const loadedNavs = results
          .filter((res): res is PromiseFulfilledResult<NavigationItem[]> => res.status === "fulfilled")
          .flatMap((res) => res.value);

        // `ns:key` labels (e.g. `planning:nav.budget`) render only once their MFE namespace is loaded
        await i18n.loadNamespaces(getNavNamespaces(loadedNavs));
        // Single apps (Shopping) stand at the top next to Home, sections follow
        const single = loadedNavs.filter((item) => !item.children?.length);
        const sections = loadedNavs.filter((item) => item.children?.length);
        setNavItems([HOME_NAV_ITEM, ...single, ...sections]);
      } finally {
        setIsNavLoading(false);
      }
    }
    loadNavigation();
  }, [i18n]);

  useEffect(() => {
    if (user?.language) {
      i18n.changeLanguage(user.language);
    }
  }, [user?.language, i18n]);

  const isLinkActive = (path: string) => isNavPathActive(path, location.pathname);
  // Only the current page is highlighted, not the item above it (Budget on its own pages)
  const isCurrent = (item: NavigationItem) =>
    isLinkActive(item.path) && !item.children?.some((child) => isLinkActive(child.path));

  const toggleSection = (key: string) => {
    const next = collapsedSections.includes(key)
      ? collapsedSections.filter((section) => section !== key)
      : [...collapsedSections, key];
    setLocalCollapsed(next);
    // A failed save does not block the menu: it keeps the local state
    if (user) updatePreferences.mutate({ navCollapsed: next });
  };

  // An app link; its own pages (Budget) show only while the user is inside it
  const renderLink = (item: NavigationItem) => (
    <SidebarMenuItem key={item.path}>
      <SidebarMenuButton
        asChild
        isActive={isCurrent(item)}
        tooltip={t(item.labelKey)}
        className={cn(isLinkActive(item.path) && !isCurrent(item) && "font-semibold")}
      >
        <NavLink to={item.path} onClick={handleNavClick}>
          {item.icon && <NavIcon name={item.icon} />}
          <span>{t(item.labelKey)}</span>
        </NavLink>
      </SidebarMenuButton>
      {!!item.children?.length && isLinkActive(item.path) && (
        <SidebarMenuSub>
          {item.children.map((child) => (
            <SidebarMenuSubItem key={child.path}>
              <SidebarMenuSubButton asChild isActive={isCurrent(child)}>
                <NavLink to={child.path} onClick={handleNavClick}>
                  <span>{t(child.labelKey)}</span>
                </NavLink>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );

  // A section (Planning, Community, Tools): its name folds it; icons-only, a line separates it instead
  const renderSection = (item: NavigationItem) => {
    const key = item.path.replace(/^\//, "");
    const folded = collapsedSections.includes(key);
    const hasCurrent = isLinkActive(item.path);
    const listId = `nav-section-${key}`;

    return (
      <SidebarMenuItem key={item.path} className="mt-2">
        <button
          type="button"
          aria-expanded={!folded}
          aria-controls={listId}
          onClick={() => toggleSection(key)}
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-semibold text-sidebar-foreground/60 outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[state=collapsed]:hidden",
            folded && hasCurrent && "text-brand-text",
          )}
        >
          <span className="min-w-0 flex-1 truncate text-left">{t(item.labelKey)}</span>
          {folded && hasCurrent && (
            <>
              <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-brand" />
              <span className="sr-only">{t("nav.containsCurrentPage")}</span>
            </>
          )}
          <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform duration-200", folded && "-rotate-90")} />
        </button>
        <div aria-hidden="true" className="mx-2 mb-1 hidden h-px bg-sidebar-border group-data-[state=collapsed]:block" />
        {(!folded || isRail) && <SidebarMenu id={listId}>{(item.children ?? []).map(renderLink)}</SidebarMenu>}
      </SidebarMenuItem>
    );
  };

  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const handleLanguageChange = (nextLang: "pl" | "en") => {
    i18n.changeLanguage(nextLang);
    if (user) updatePreferences.mutate({ language: nextLang });
  };

  const handleThemeChange = (nextTheme: "light" | "dark") => {
    setTheme(nextTheme);
    if (user) updatePreferences.mutate({ darkMode: nextTheme === "dark" });
  };

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground font-sans">
      {/* Collapsible Left Sidebar */}
      <Sidebar>
        {/* Sidebar Header / Logo */}
        <SidebarHeader className="h-14 border-b border-sidebar-border/50 flex items-center justify-between px-2">
          <NavLink
            to="/"
            onClick={() => isMobile && setOpenMobile(false)}
            className="flex items-center gap-2.5 w-full focus:outline-none overflow-hidden"
          >
            <img src="/flaner-icon.svg" alt="" className="size-10 shrink-0 select-none rounded-lg shadow-md shadow-brand/15" />
            <span className="text-2xl font-black tracking-wider text-brand-text truncate select-none">FLANER</span>
          </NavLink>
        </SidebarHeader>

        {/* Sidebar Navigation Links */}
        <SidebarContent className="px-2 py-2">
          <SidebarMenu>
            {navItems.map((item) => (item.children?.length ? renderSection(item) : renderLink(item)))}

            {isNavLoading && navItems.length <= 1 && (
              <div className="flex flex-col gap-1.5 md:gap-1 pt-1">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-[44px] md:h-[32px] rounded-lg md:rounded-md bg-sidebar-accent/40 animate-pulse w-full"
                  />
                ))}
              </div>
            )}
          </SidebarMenu>
        </SidebarContent>

        {/* Sidebar Footer with Profile Dropdown */}
        <SidebarFooter>
          <SidebarMenu>
            <NotificationsPopover center={notificationCenter} />
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    className="w-full data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground md:pl-[3px] md:!px-1"
                    tooltip={t("nav.profile")}
                  >
                    <Profile
                      username={user?.username}
                      avatarUrl={user?.avatarUrl}
                      size="sm"
                      showName={true}
                      nameClassName=""
                    />
                    <ChevronsUpDown className="ml-auto size-4 text-muted-foreground shrink-0" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-[calc(100vw-2.5rem)] max-w-xs md:w-56"
                  side={isMobile ? "top" : "right"}
                  align={isMobile ? "center" : "end"}
                  sideOffset={isMobile ? 10 : 6}
                >
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-semibold leading-none text-foreground">{user?.username}</p>
                      <p className="text-xs leading-none text-muted-foreground">{user?.email}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Globe className="size-4 mr-2" />
                      <span>{t("nav.language")}</span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent sideOffset={isMobile ? -130 : 4}>
                      <DropdownMenuItem
                        onClick={() => handleLanguageChange("pl")}
                        className={cn(i18n.language === "pl" && "text-brand-text font-semibold")}
                      >
                        {t("nav.langPl")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => handleLanguageChange("en")}
                        className={cn(i18n.language === "en" && "text-brand-text font-semibold")}
                      >
                        {t("nav.langEn")}
                      </DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <SunMoon className="size-4 mr-2" />
                      <span>{t("nav.theme")}</span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent sideOffset={isMobile ? -130 : 4}>
                      <DropdownMenuItem
                        onClick={() => handleThemeChange("light")}
                        className={cn(!isDark && "text-brand-text font-semibold")}
                      >
                        {t("nav.themeLight")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => handleThemeChange("dark")}
                        className={cn(isDark && "text-brand-text font-semibold")}
                      >
                        {t("nav.themeDark")}
                      </DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <NavLink
                      to={`/${MFE_NAMES.SETTINGS}`}
                      onClick={() => isMobile && setOpenMobile(false)}
                      className="w-full flex items-center"
                    >
                      <Settings className="size-4 mr-2" />
                      <span>{t("nav.settings")}</span>
                    </NavLink>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => signOutUser()}
                    className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                  >
                    <LogOut className="size-4 mr-2" />
                    <span>{t("nav.signOut")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      {isMobile && <NotificationsSheet center={notificationCenter} />}

      {/* Main Content Layout Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Mobile Header (Visible only on mobile screen widths) */}
        <header className="flex md:hidden sticky top-0 z-40 h-14 items-center justify-between border-b border-sidebar-border bg-sidebar px-4">
          <div className="flex items-center gap-3">
            <SidebarTrigger label={t("nav.toggleSidebar")} className="size-10 [&_svg]:size-5 rounded-xl" />
            <NavLink
              to="/"
              onClick={() => isMobile && setOpenMobile(false)}
              className="flex items-center gap-2 focus:outline-none select-none"
            >
              <img src="/flaner-icon.svg" alt="" className="size-8 shrink-0 rounded-md" />
              <span className="text-lg font-black tracking-wider text-brand-text">FLANER</span>
            </NavLink>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-xl [&_svg]:size-5"
            onClick={() => notificationCenter.setOpen(true)}
          >
            <span className="relative">
              <Bell aria-hidden="true" />
              {notificationCenter.unreadCount > 0 && (
                <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-brand" />
              )}
            </span>
            <span className="sr-only">
              {t("nav.notifications")}
              {notificationCenter.unreadCount > 0 && ` ${notificationCenter.unreadCount}`}
            </span>
          </Button>
        </header>

        {/* Page Container */}
        <div className="flex-1 relative flex flex-col">
          {/* Desktop Floating Trigger Button (Visible only on desktop, positioned top-left of content) */}
          <div className="hidden md:block absolute top-4 left-6 z-30">
            <SidebarTrigger label={t("nav.toggleSidebar")} />
          </div>

          {/* Clipped, not hidden: `hidden` makes it a scroll container, inside which nothing sticks to the window */}
          <main className="flex-1 py-3 md:py-8 md:pt-16 px-2.5 sm:px-4 md:px-6 overflow-x-clip">
            {isNavigating ? (
              <LoadingFallback />
            ) : (
              <Suspense fallback={<LoadingFallback />}>
                <Outlet />
              </Suspense>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default ShellLayout;

import { MFE_NAMES } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { useTheme } from "@flaner/shared/hooks";
import { type NavigationItem } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import {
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
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@flaner/ui-components";
import { ChevronRight, ChevronsUpDown, Globe, LogOut, Settings, SunMoon } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation, useNavigation } from "react-router";
import { loadMfeNavigation } from "../../mf";
import { NotificationsPopover } from "../notifications/NotificationsPopover";
import { useUpdateUserPreferencesMutation } from "../../hooks";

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
  const { isMobile, setOpenMobile } = useSidebar();
  const { user, signOutUser } = useAuth();
  const updatePreferences = useUpdateUserPreferencesMutation();
  const { t, i18n } = useTranslation("common");
  const { isDark, setTheme } = useTheme();
  const navigation = useNavigation();
  const location = useLocation();
  const isNavigating = navigation.state === "loading";

  const [navItems, setNavItems] = useState<NavigationItem[]>([HOME_NAV_ITEM]);
  const [isNavLoading, setIsNavLoading] = useState(true);

  // Track expanded menu items (using path as key)
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});

  useEffect(() => {
    async function loadNavigation() {
      setIsNavLoading(true);
      try {
        const names = Object.values(MFE_NAMES).filter((name) => name !== MFE_NAMES.SETTINGS);
        const results = await Promise.allSettled(names.map((name) => loadMfeNavigation(name)));
        const loadedNavs = results
          .filter((res): res is PromiseFulfilledResult<NavigationItem[]> => res.status === "fulfilled")
          .flatMap((res) => res.value);

        // `ns:key` labels (e.g. `planning:nav.budget`) render only once their MFE namespace is loaded
        await i18n.loadNamespaces(getNavNamespaces(loadedNavs));
        setNavItems([HOME_NAV_ITEM, ...loadedNavs]);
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

  const toggleExpanded = (path: string, event?: React.MouseEvent) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    setExpandedItems((prev) => {
      const current = prev[path] ?? isLinkActive(path);
      return {
        ...prev,
        [path]: !current,
      };
    });
  };

  const renderExpandToggle = (item: NavigationItem, isExpanded: boolean) => (
    <SidebarMenuAction
      onClick={(e) => toggleExpanded(item.path, e)}
      aria-expanded={isExpanded}
      aria-label={t("nav.toggleSection", { label: t(item.labelKey) })}
    >
      <ChevronRight className={cn("size-4 transition-transform duration-200", isExpanded && "rotate-90")} />
    </SidebarMenuAction>
  );

  // Levels 2+ : no icons; an item with children gets its own chevron and nested list
  const renderSubItems = (items: NavigationItem[]) => (
    <SidebarMenuSub>
      {items.map((subItem) => {
        const hasChildren = !!subItem.children?.length;
        const isExpanded = expandedItems[subItem.path] ?? isLinkActive(subItem.path);

        return (
          <SidebarMenuSubItem key={subItem.path}>
            {/* The toggle centres on this row, not on the whole item with its open sub-list */}
            <div className="relative">
              <SidebarMenuSubButton asChild isActive={isLinkActive(subItem.path)} className={cn(hasChildren && "pr-10 md:pr-8")}>
                <NavLink to={subItem.path} onClick={handleNavClick}>
                  <span>{t(subItem.labelKey)}</span>
                </NavLink>
              </SidebarMenuSubButton>
              {hasChildren && renderExpandToggle(subItem, isExpanded)}
            </div>
            {hasChildren && isExpanded && renderSubItems(subItem.children ?? [])}
          </SidebarMenuSubItem>
        );
      })}
    </SidebarMenuSub>
  );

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
            {navItems.map((item) => {
              const hasChildren = item.children && item.children.length > 0;
              const isExpanded = expandedItems[item.path] ?? isLinkActive(item.path);

              return (
                <SidebarMenuItem key={item.path}>
                  <div className="relative w-full flex items-center">
                    <SidebarMenuButton asChild isActive={isLinkActive(item.path)} tooltip={t(item.labelKey)}>
                      <NavLink to={item.path} onClick={handleNavClick}>
                        {item.icon && <NavIcon name={item.icon} />}
                        <span>{t(item.labelKey)}</span>
                      </NavLink>
                    </SidebarMenuButton>

                    {hasChildren && renderExpandToggle(item, isExpanded)}
                  </div>

                  {hasChildren && isExpanded && renderSubItems(item.children ?? [])}
                </SidebarMenuItem>
              );
            })}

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
            <NotificationsPopover />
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
        </header>

        {/* Page Container */}
        <div className="flex-1 relative flex flex-col">
          {/* Desktop Floating Trigger Button (Visible only on desktop, positioned top-left of content) */}
          <div className="hidden md:block absolute top-4 left-6 z-30">
            <SidebarTrigger label={t("nav.toggleSidebar")} />
          </div>

          <main className="flex-1 py-3 md:py-8 md:pt-16 px-2.5 sm:px-4 md:px-6 overflow-x-hidden">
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

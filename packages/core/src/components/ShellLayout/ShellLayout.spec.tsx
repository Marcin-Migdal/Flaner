import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders, createTestI18n, createMockUser } from "@flaner/test-utils";
import { ShellLayout } from "./ShellLayout";

const mockSignOutUser = vi.fn();
const mockUpdateUser = vi.fn();
const mockSetTheme = vi.fn();

const signedIn = {
  user: createMockUser({ uid: "test-user-123", username: "Marcin", language: "pl", darkMode: false }),
  auth: { signOutUser: mockSignOutUser, updateUser: mockUpdateUser },
};

let mockNavigationState = "idle";
let mockPathname = "/";

let mockIsMobile = false;
let mockIsDark = false;
const mockUpdateUserProfile = vi.fn().mockResolvedValue(undefined);

vi.mock("@flaner/shared/hooks", async () => {
  const actual = await vi.importActual("@flaner/shared/hooks");
  return {
    ...actual,
    useTheme: () => ({
      isDark: mockIsDark,
      setTheme: mockSetTheme,
    }),
    useIsMobile: () => mockIsMobile,
  };
});

vi.mock("@flaner/shared/api", async () => ({
  ...(await vi.importActual("@flaner/shared/api")),
  updateUserProfile: (...args: unknown[]) => mockUpdateUserProfile(...args),
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual("react-router");
  return {
    ...actual,
    useNavigation: () => ({ state: mockNavigationState }),
    useLocation: () => ({ pathname: mockPathname }),
  };
});

vi.mock("../../mf", () => ({
  loadMfeNavigation: vi.fn().mockImplementation(async (name: string) => {
    if (name === "community") {
      return [
        {
          path: "/community",
          labelKey: "nav.community",
          icon: "users",
          children: [{ path: "/community/friends", labelKey: "nav.friends" }],
        },
      ];
    }
    if (name === "planning") {
      return [
        {
          path: "/planning",
          labelKey: "nav.planning",
          icon: "calendar",
          children: [
            {
              path: "/planning/budget",
              labelKey: "planning:nav.budget",
              children: [
                { path: "/planning/budget/summary", labelKey: "planning:nav.budgetSummary" },
                { path: "/planning/budget/transactions", labelKey: "planning:nav.budgetTransactions" },
              ],
            },
            // Shares the "/planning/budget" prefix without a "/" boundary
            { path: "/planning/budgeting", labelKey: "nav.budgeting" },
          ],
        },
      ];
    }
    return [];
  }),
}));

vi.mock("../notifications/NotificationsPopover", () => ({
  NotificationsPopover: () => <div data-testid="notifications-popover" />,
}));

vi.mock("../notifications/NotificationsSheet", () => ({
  NotificationsSheet: () => <div data-testid="notifications-sheet" />,
}));

// The notifications listener (Firestore) is covered by its own specs
const mockSetNotificationsOpen = vi.fn();
let mockUnreadCount = 0;
vi.mock("../../hooks/useNotificationCenter", () => ({
  useNotificationCenter: () => ({ unreadCount: mockUnreadCount, setOpen: mockSetNotificationsOpen }),
}));

describe("ShellLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile = false;
    mockUnreadCount = 0;
  });

  const i18n = createTestI18n({
    en: {
      common: {
        "nav.home": "Start",
        "nav.community": "Społeczność",
        "nav.friends": "Znajomi",
        "nav.profile": "Profil",
        "nav.language": "Język",
        "nav.langPl": "Polski",
        "nav.langEn": "English",
        "nav.theme": "Motyw",
        "nav.themeLight": "Jasny",
        "nav.themeDark": "Ciemny",
        "nav.settings": "Ustawienia",
        "nav.signOut": "Wyloguj się",
        "nav.planning": "Planowanie",
        "nav.budgeting": "Budżetowanie",
        "nav.toggleSidebar": "Toggle Sidebar",
        "nav.notifications": "Powiadomienia",
      },
      planning: {
        nav: { budget: "Budżet", budgetSummary: "Podsumowanie", budgetTransactions: "Transakcje" },
      },
    },
  });

  it("renders brand logo, navigation items, notifications popover, and profile", async () => {
    renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

    expect(screen.getAllByText("FLANER").length).toBeGreaterThan(0);
    expect(screen.getByTestId("notifications-popover")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Start")).toBeInTheDocument();
      expect(screen.getByText("Społeczność")).toBeInTheDocument();
    });
  });

  it("renders navigation loading fallback when route transition is pending", async () => {
    mockNavigationState = "loading";
    const { container } = renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    mockNavigationState = "idle";
    await waitFor(() => {
      expect(screen.getByText("Start")).toBeInTheDocument();
    });
  });

  it("opens profile dropdown and executes sign out", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

    const profileButton = screen.getByText("Marcin");
    await user.click(profileButton);

    const signOutItem = await screen.findByText("Wyloguj się");
    await user.click(signOutItem);

    expect(mockSignOutUser).toHaveBeenCalled();
  });

  it("changes language and persists to firestore with error handling", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

    const profileButton = screen.getByText("Marcin");
    await user.click(profileButton);

    const langSubTrigger = await screen.findByText("Język");
    await user.hover(langSubTrigger);

    const enOption = await screen.findByText("English");
    fireEvent.click(enOption);

    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith({ language: "en" });
    });
    expect(mockUpdateUserProfile).toHaveBeenCalled();

    // A failed write leaves the profile in the context untouched
    mockUpdateUserProfile.mockRejectedValueOnce(new Error("Firestore write error"));

    await user.click(profileButton);
    const langSubTrigger2 = await screen.findByText("Język");
    await user.hover(langSubTrigger2);
    const plOption = await screen.findByText("Polski");
    fireEvent.click(plOption);

    await waitFor(() => expect(mockUpdateUserProfile).toHaveBeenCalledTimes(2));
    expect(mockUpdateUser).not.toHaveBeenCalledWith({ language: "pl" });
  });

  it("changes theme and persists to firestore with error handling", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

    const profileButton = screen.getByText("Marcin");
    await user.click(profileButton);

    const themeSubTrigger = await screen.findByText("Motyw");
    await user.hover(themeSubTrigger);

    const darkOption = await screen.findByText("Ciemny");
    fireEvent.click(darkOption);

    expect(mockSetTheme).toHaveBeenCalledWith("dark");
    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith({ darkMode: true });
    });

    // A failed write leaves the profile in the context untouched
    mockUpdateUserProfile.mockRejectedValueOnce(new Error("Theme write error"));

    await user.click(profileButton);
    const themeSubTrigger2 = await screen.findByText("Motyw");
    await user.hover(themeSubTrigger2);
    const lightOption = await screen.findByText("Jasny");
    fireEvent.click(lightOption);

    expect(mockSetTheme).toHaveBeenCalledWith("light");
    await waitFor(() => expect(mockUpdateUserProfile).toHaveBeenCalledTimes(2));
    expect(mockUpdateUser).not.toHaveBeenCalledWith({ darkMode: false });
  });

  it("toggles expandable navigation item and navigates on mobile", async () => {
    const user = userEvent.setup();
    mockIsMobile = true;

    renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

    // Click mobile header logo link directly while sidebar is closed
    const headerLogo = screen.getByRole("link", { name: /FLANER/i });
    await user.click(headerLogo);

    // Open mobile sidebar sheet
    const toggleSidebar = screen.getAllByRole("button", { name: /toggle sidebar/i })[0];
    await user.click(toggleSidebar);

    await waitFor(() => {
      expect(screen.getByText("Społeczność")).toBeInTheDocument();
    });

    // Click all logo links while sidebar is open
    const openLogoLinks = screen.getAllByRole("link").filter((l) => l.getAttribute("href") === "/");
    for (const link of openLogoLinks) {
      await user.click(link);
    }

    // Reopen sidebar
    await user.click(toggleSidebar);

    // Sections start unfolded: the app link is clickable on mobile
    const friendsSubItem = await screen.findByText("Znajomi");
    await user.click(friendsSubItem);

    // Reopen sidebar to test home link
    await user.click(toggleSidebar);
    const homeLink = await screen.findByText("Start");
    await user.click(homeLink);

    // Reopen sidebar to test profile settings link on mobile
    await user.click(toggleSidebar);
    const profileButton = await screen.findByText("Marcin");
    await user.click(profileButton);
    const settingsLink = await screen.findByText("Ustawienia");
    await user.click(settingsLink);
  });

  it("opens the notifications from the phone top bar and announces the unread count there", async () => {
    const user = userEvent.setup();
    mockIsMobile = true;
    const { rerender } = renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });
    const topBar = within(screen.getByRole("banner"));

    await user.click(topBar.getByRole("button", { name: "Powiadomienia" }));

    expect(mockSetNotificationsOpen).toHaveBeenCalledWith(true);
    // The menu stays closed
    expect(screen.queryByText("Start")).not.toBeInTheDocument();

    mockUnreadCount = 3;
    rerender(<ShellLayout />);
    expect(topBar.getByRole("button", { name: "Powiadomienia 3" })).toBeInTheDocument();
  });

  it("handles dark mode active state in theme submenu", async () => {
    const user = userEvent.setup();
    mockIsDark = true;

    renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

    const profileButton = screen.getByText("Marcin");
    await user.click(profileButton);

    // Open Theme submenu
    const themeSubTrigger = await screen.findByText("Motyw");
    await user.hover(themeSubTrigger);

    // Click dark theme
    const darkOption = await screen.findByText("Ciemny");
    fireEvent.click(darkOption);

    expect(mockSetTheme).toHaveBeenCalledWith("dark");
    await waitFor(() => expect(mockUpdateUserProfile).toHaveBeenCalled());

    mockIsDark = false;
  });

  it("renders with null user gracefully", () => {
    renderWithProviders(<ShellLayout />, { user: null });
    expect(screen.getByText("nav.home")).toBeInTheDocument();
  });

  it("labels the sidebar toggles from the translation file (Polish)", async () => {
    const plI18n = createTestI18n({ pl: { common: { "nav.toggleSidebar": "Przełącz panel boczny" } } });
    await plI18n.changeLanguage("pl");
    renderWithProviders(<ShellLayout />, { i18nInstance: plI18n, ...signedIn });

    const toggles = screen.getAllByRole("button", { name: "Przełącz panel boczny" });
    expect(toggles.length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /toggle sidebar/i })).not.toBeInTheDocument();
  });

  describe("three-level navigation", () => {
    afterEach(() => {
      mockPathname = "/";
    });

    it("highlights only the current page and shows the Budget pages only inside the Budget", async () => {
      mockPathname = "/planning/budget/transactions";
      renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

      // Labels come from the planning namespace
      expect(await screen.findByRole("link", { name: "Transakcje" })).toHaveAttribute("data-active", "true");
      expect(screen.getByRole("link", { name: "Budżet" })).toHaveAttribute("data-active", "false");
      expect(screen.getByRole("link", { name: "Podsumowanie" })).toHaveAttribute("data-active", "false");
      expect(screen.getByRole("link", { name: "Budżetowanie" })).toHaveAttribute("data-active", "false");
      // A section is a fold toggle, not a page
      expect(screen.queryByRole("link", { name: "Planowanie" })).not.toBeInTheDocument();
    });

    it("hides the Budget pages outside the Budget", async () => {
      mockPathname = "/community/friends";
      renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

      expect(await screen.findByRole("link", { name: "Budżet" })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Podsumowanie" })).not.toBeInTheDocument();
    });

    it("folds a section at once and saves it on the profile", async () => {
      mockPathname = "/planning/budget/transactions";
      const user = userEvent.setup();
      renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

      const planning = await screen.findByRole("button", { name: "Planowanie" });
      expect(planning).toHaveAttribute("aria-expanded", "true");

      await user.click(planning);

      expect(planning).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("link", { name: "Budżet" })).not.toBeInTheDocument();
      // The folded section holds the current page: it says so
      expect(within(planning).getByText("nav.containsCurrentPage")).toBeInTheDocument();
      expect(mockUpdateUserProfile).toHaveBeenCalledWith(signedIn.user?.uid, { navCollapsed: ["planning"] });
    });

    it("starts with the sections folded on the profile and ignores unknown keys", async () => {
      renderWithProviders(<ShellLayout />, {
        i18nInstance: i18n,
        ...signedIn,
        user: createMockUser({ uid: "test-user-123", username: "Marcin", navCollapsed: ["community", "removed-section"] }),
      });

      expect(await screen.findByRole("button", { name: "Społeczność" })).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("link", { name: "Znajomi" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Planowanie" })).toHaveAttribute("aria-expanded", "true");
    });

    it("keeps the fold when saving fails", async () => {
      mockUpdateUserProfile.mockRejectedValueOnce(new Error("offline"));
      const user = userEvent.setup();
      renderWithProviders(<ShellLayout />, { i18nInstance: i18n, ...signedIn });

      const community = await screen.findByRole("button", { name: "Społeczność" });
      await user.click(community);

      await waitFor(() => expect(mockUpdateUserProfile).toHaveBeenCalled());
      expect(community).toHaveAttribute("aria-expanded", "false");
    });
  });
});

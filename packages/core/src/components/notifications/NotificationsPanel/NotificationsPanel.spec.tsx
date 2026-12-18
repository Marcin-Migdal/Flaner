import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createMockNotification, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import type { AppNotification } from "@flaner/shared/api";
import type { NotificationCenter } from "../../../hooks/useNotificationCenter";
import { NotificationsPanel } from "./NotificationsPanel";

const { mockFetchNextPage, readQuery } = vi.hoisted(() => ({
  mockFetchNextPage: vi.fn(),
  readQuery: {
    current: { pages: [] as { notifications: AppNotification[] }[], hasNextPage: false, isLoading: false },
  },
}));

vi.mock("../../../hooks", () => ({
  useReadNotifications: () => ({
    data: { pages: readQuery.current.pages },
    fetchNextPage: mockFetchNextPage,
    hasNextPage: readQuery.current.hasNextPage,
    isFetchingNextPage: false,
    isLoading: readQuery.current.isLoading,
  }),
}));

vi.mock("../../../utils/loadNotificationTargets", () => ({
  loadNotificationTargets: async () => ({}),
  loadNotificationAnswers: async () => ({}),
}));

const i18nInstance = createTestI18n({
  en: {
    common: {
      "notifications.tabs.new": "New",
      "notifications.tabs.newCount": "New · {{count}}",
      "notifications.tabs.read": "Read",
      "notifications.markAllRead": "Mark all as read",
      "notifications.today": "Today",
      "notifications.earlier": "Earlier",
      "notifications.empty.title": "You're all caught up",
      "notifications.readPlaceholder.title": "No read notifications",
      "notifications.loadMore": "Load more",
    },
  },
});

const center = (overrides: Partial<NotificationCenter> = {}): NotificationCenter => ({
  open: true,
  setOpen: vi.fn(),
  unread: [],
  unreadCount: 0,
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  ...overrides,
});

const notification = (id: string, senderUsername: string, createdAt: number) =>
  createMockNotification({ id, senderUsername, createdAt, type: "friend_request_accepted" });

const renderPanel = (value: NotificationCenter) => renderWithProviders(<NotificationsPanel center={value} />, { i18nInstance, user: null });

describe("NotificationsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readQuery.current = { pages: [], hasNextPage: false, isLoading: false };
  });

  it("is all caught up without unread notifications, and offers no mark all", () => {
    renderPanel(center());

    expect(screen.getByRole("tab", { name: "New" })).toBeInTheDocument();
    expect(screen.getByText("You're all caught up")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark all as read" })).not.toBeInTheDocument();
  });

  it("groups the unread ones into Today and Earlier and marks them all read", async () => {
    const user = userEvent.setup();
    const markAllAsRead = vi.fn();
    renderPanel(
      center({
        unread: [notification("n1", "kasia_m", Date.now()), notification("n2", "ola", new Date(2026, 0, 2).getTime())],
        unreadCount: 2,
        markAllAsRead,
      }),
    );

    expect(screen.getByRole("tab", { name: "New · 2" })).toBeInTheDocument();
    const [today, earlier] = screen.getAllByRole("list");
    expect(today).toHaveTextContent("kasia_m");
    expect(earlier).toHaveTextContent("ola");
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Earlier")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(markAllAsRead).toHaveBeenCalled();
  });

  it("leaves out an empty group", () => {
    renderPanel(center({ unread: [notification("n1", "kasia_m", Date.now())], unreadCount: 1 }));

    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.queryByText("Earlier")).not.toBeInTheDocument();
  });

  it("lists the read ones and loads more", async () => {
    const user = userEvent.setup();
    readQuery.current = { pages: [{ notifications: [{ ...notification("r1", "bob", Date.now()), read: true }] }], hasNextPage: true, isLoading: false };
    renderPanel(center());

    await user.click(screen.getByRole("tab", { name: "Read" }));
    expect(screen.getByText("bob")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(mockFetchNextPage).toHaveBeenCalled();
  });

  it("shows the read placeholder and the loading state", async () => {
    const user = userEvent.setup();
    const { rerender } = renderPanel(center());

    await user.click(screen.getByRole("tab", { name: "Read" }));
    expect(screen.getByText("No read notifications")).toBeInTheDocument();

    readQuery.current = { ...readQuery.current, isLoading: true };
    rerender(<NotificationsPanel center={center()} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("closes the list when a notification opens", async () => {
    const user = userEvent.setup();
    const setOpen = vi.fn();
    renderPanel(center({ unread: [notification("n1", "kasia_m", Date.now())], unreadCount: 1, setOpen }));

    await user.click(screen.getByRole("button", { name: /kasia_m/ }));

    expect(setOpen).toHaveBeenCalledWith(false);
  });
});

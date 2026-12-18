import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { createMockNotification, renderHookWithProviders, renderWithProviders } from "@flaner/test-utils";
import type { AppNotification } from "@flaner/shared/api";
import { useNotificationCenter } from "./useNotificationCenter";

const { mockNavigate, mockToastCustom, mockToastDismiss, mockMarkAsRead, listener } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockToastCustom: vi.fn<(render: (id: string | number) => ReactElement, options?: { id?: string; duration?: number }) => void>(),
  mockToastDismiss: vi.fn(),
  mockMarkAsRead: vi.fn(),
  listener: { onNew: (_: AppNotification[]) => {}, notifications: [] as AppNotification[] },
}));

vi.mock("react-router", async () => ({
  ...(await vi.importActual("react-router")),
  useNavigate: () => mockNavigate,
}));

vi.mock("../../utils/loadNotificationTargets", () => ({
  loadNotificationTargets: async () => ({ friend_request: () => "/community/friends#friend-requests" }),
}));

vi.mock("@flaner/shared/utils", async () => ({
  ...(await vi.importActual("@flaner/shared/utils")),
  toast: { custom: mockToastCustom, dismiss: mockToastDismiss },
}));

vi.mock("../useNotifications", () => ({
  useNotifications: ({ onNew }: { onNew: (notifications: AppNotification[]) => void }) => {
    listener.onNew = onNew;
    return {
      notifications: listener.notifications,
      unreadCount: listener.notifications.filter((n) => !n.read).length,
      markAsRead: mockMarkAsRead,
      markAllAsRead: vi.fn(),
    };
  },
}));

const incoming = (id: string) => createMockNotification({ id, senderUsername: "Alice", type: "friend_request" });

const renderCenter = () => renderHookWithProviders(() => useNotificationCenter());

describe("useNotificationCenter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listener.notifications = [];
  });

  it("lists only the unread notifications", () => {
    listener.notifications = [incoming("n1"), { ...incoming("n2"), read: true }];
    const { result } = renderCenter();

    expect(result.current.unread.map(({ id }) => id)).toEqual(["n1"]);
    expect(result.current.unreadCount).toBe(1);
  });

  it("shows at most 3 toasts, keyed by notification id", () => {
    renderCenter();

    act(() => listener.onNew(["n1", "n2", "n3", "n4"].map(incoming)));

    expect(mockToastCustom).toHaveBeenCalledTimes(3);
    expect(mockToastCustom.mock.calls.map(([, options]) => options?.id)).toEqual(["n1", "n2", "n3"]);
  });

  it("clicking a toast marks it read, opens its target and dismisses it", async () => {
    const user = userEvent.setup();
    renderCenter();
    act(() => listener.onNew([incoming("n1")]));

    const [render] = mockToastCustom.mock.calls[0];
    renderWithProviders(render("toast-1"));
    await user.click(screen.getByText("notifications.friendRequest"));

    expect(mockMarkAsRead).toHaveBeenCalledWith("n1");
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/community/friends#friend-requests"));
    expect(mockToastDismiss).toHaveBeenCalledWith("toast-1");
  });

  it("shows no toast while the list is open", () => {
    const { result } = renderCenter();
    act(() => result.current.setOpen(true));

    act(() => listener.onNew([incoming("n1")]));

    expect(mockToastCustom).not.toHaveBeenCalled();
  });
});

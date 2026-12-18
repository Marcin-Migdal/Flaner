import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import type { NotificationCenter } from "../../../hooks/useNotificationCenter";
import { NotificationsSheet } from "./NotificationsSheet";

vi.mock("../NotificationsPanel", () => ({ NotificationsPanel: () => <p>notifications list</p> }));

const i18nInstance = createTestI18n({ en: { common: { "nav.notifications": "Notifications" } } });

const center = (overrides: Partial<NotificationCenter> = {}): NotificationCenter => ({
  open: true,
  setOpen: vi.fn(),
  unread: [],
  unreadCount: 0,
  markAsRead: vi.fn(),
  markAllAsRead: vi.fn(),
  ...overrides,
});

describe("NotificationsSheet", () => {
  it("shows the list in a titled sheet while open, and closes it", async () => {
    const user = userEvent.setup();
    const setOpen = vi.fn();
    renderWithProviders(<NotificationsSheet center={center({ setOpen })} />, { i18nInstance });

    expect(screen.getByRole("dialog", { name: "Notifications" })).toHaveTextContent("notifications list");

    await user.click(screen.getByRole("button", { name: "close" }));
    expect(setOpen).toHaveBeenCalledWith(false);
  });

  it("renders nothing while closed", () => {
    renderWithProviders(<NotificationsSheet center={center({ open: false })} />, { i18nInstance });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

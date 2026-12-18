import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type SetStateAction } from "react";
import { describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { SidebarProvider, useSidebar } from "@flaner/ui-components";
import type { NotificationCenter } from "../../../hooks/useNotificationCenter";
import { NotificationsPopover } from "./NotificationsPopover";

const { device } = vi.hoisted(() => ({ device: { isMobile: false } }));

vi.mock("@flaner/shared/hooks", () => ({ useIsMobile: () => device.isMobile }));

vi.mock("../NotificationsPanel", () => ({ NotificationsPanel: () => <p>notifications list</p> }));

const i18nInstance = createTestI18n({ en: { common: { "nav.notifications": "Notifications" } } });

/** Shows whether the phone menu is open, to see the trigger close it. */
function MenuState() {
  const { openMobile } = useSidebar();
  return <p>{openMobile ? "menu open" : "menu closed"}</p>;
}

function Harness({ unreadCount = 0, onOpen = vi.fn() }: { unreadCount?: number; onOpen?: (open: SetStateAction<boolean>) => void }) {
  const [open, setOpen] = useState(false);
  const center: NotificationCenter = {
    open,
    setOpen: (next) => {
      onOpen(next);
      setOpen(next);
    },
    unread: [],
    unreadCount,
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  };
  return (
    <SidebarProvider>
      <NotificationsPopover center={center} />
      <MenuState />
    </SidebarProvider>
  );
}

describe("NotificationsPopover", () => {
  beforeEach(() => {
    device.isMobile = false;
  });

  it("counts the unread notifications, up to 99+", () => {
    const { unmount } = renderWithProviders(<Harness unreadCount={3} />, { i18nInstance });
    expect(screen.getByRole("button", { name: /Notifications/ })).toHaveTextContent("3");
    unmount();

    renderWithProviders(<Harness unreadCount={105} />, { i18nInstance });
    expect(screen.getByRole("button", { name: /Notifications/ })).toHaveTextContent("99+");
  });

  it("opens the list in a popover next to the menu on desktop", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness />, { i18nInstance });

    await user.click(screen.getByRole("button", { name: /Notifications/ }));

    expect(screen.getByRole("dialog", { name: "Notifications" })).toHaveTextContent("notifications list");
  });

  it("on a phone closes the menu and opens the sheet instead", async () => {
    device.isMobile = true;
    const user = userEvent.setup();
    const onOpen = vi.fn();
    renderWithProviders(<Harness onOpen={onOpen} />, { i18nInstance });

    await user.click(screen.getByRole("button", { name: /Notifications/ }));

    expect(onOpen).toHaveBeenCalledWith(true);
    expect(screen.getByText("menu closed")).toBeInTheDocument();
    expect(screen.queryByText("notifications list")).not.toBeInTheDocument();
  });
});

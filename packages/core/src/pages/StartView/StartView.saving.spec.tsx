import { loadRemote } from "@module-federation/runtime";
import type { WidgetProps } from "@flaner/shared/types";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { Toaster } from "@flaner/ui-components";
import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FirebaseError } from "firebase/app";
import { Link, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
import type * as DashboardsApi from "../../api/dashboards";
import type { DashboardArrangement, DashboardDoc } from "../../api/dashboards";
import { createQueryClient } from "../../utils/createQueryClient";
import { StartView } from "./StartView";

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

/** The account's dashboard as the server and this device know it; `push` is the server's news to an open Start */
const account = vi.hoisted(() => ({
  read: vi.fn<() => Promise<DashboardDoc>>(),
  readFromDevice: vi.fn<() => Promise<DashboardDoc>>(),
  save: vi.fn<(arrangement: DashboardArrangement) => Promise<void>>(),
  listeners: new Set<(dashboard: DashboardDoc) => void>(),
}));
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => account.read(),
  getDashboardFromDevice: () => account.readFromDevice(),
  subscribeToDashboard: (_uid, onChange) => {
    account.listeners.add(onChange);
    return () => account.listeners.delete(onChange);
  },
  saveDashboardArrangement: (_uid, arrangement) => account.save(arrangement),
  dismissWidgets: () => Promise.resolve(),
}));
const push = (dashboard: DashboardDoc) => act(async () => account.listeners.forEach((onChange) => onChange(dashboard)));

const FakeWidget = ({ size, rows }: WidgetProps) => <p>{`${size}, ${rows} rows`}</p>;

/** The Calendar alone, `w` columns wide; the default has it on the right */
const calendarOf = (w: number): DashboardDoc => ({
  arrangement: {
    widgets: [{ id: "calendar", phone: { x: 0, y: 0, w: 1, h: 2 }, desktop: { x: 0, y: 0, w, h: 3 } }],
    quickActions: ["addEvent"],
  },
});
const [SMALL, MEDIUM, LARGE] = [calendarOf(2), calendarOf(3), calendarOf(4)];

const never = () => new Promise<never>(() => {});
const notOnDevice = () => Promise.reject(new FirebaseError("unavailable", "Not in the cache"));

let isOnline = true;
const setOnline = (online: boolean) =>
  act(async () => {
    isOnline = online;
    onlineManager.setOnline(online);
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  });

const openStart = (lng = "en") => {
  const i18nInstance = createTestI18n({ en: { common: en }, pl: { common: pl } });
  void i18nInstance.changeLanguage(lng);
  const ui = (
    <>
      <Link to="/">To Start</Link>
      <Link to="/settings">To Settings</Link>
      <Routes>
        <Route path="/" element={<StartView />} />
        <Route path="/settings" element={<h1>Settings</h1>} />
      </Routes>
      <Toaster />
    </>
  );
  // The app's own client: a failed load must not add its general toast to the message
  return renderWithProviders(ui, { i18nInstance, user: createMockUser(), queryClient: createQueryClient() });
};

const user = userEvent.setup({ advanceTimers: (ms) => (vi.isFakeTimers() ? vi.advanceTimersByTimeAsync(ms) : undefined) });
const click = (name: string, role: "button" | "link" = "button") => user.click(screen.getByRole(role, { name }));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const expectCalendar = async (columns: number) =>
  waitFor(() => expect(screen.getByRole("region", { name: "Calendar" })).toHaveStyle({ gridColumn: `1 / span ${columns}` }));
const isLoading = () => screen.queryByRole("status", { name: "Loading..." }) !== null;
const resizeTo = async (name: string) => {
  await click("Options of the widget Calendar");
  await user.click(await screen.findByRole("menuitemradio", { name }));
};
const goToSettings = async () => {
  await click("To Settings", "link");
  await screen.findByRole("heading", { name: "Settings" });
};
const leaveDialog = () => screen.findByRole("dialog", { name: "Unsaved Changes" });

const expectNothingToShow = async () => {
  expect(await screen.findByRole("heading", { name: "Could not load your dashboard" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Calendar" })).not.toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "Quick actions" })).not.toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: /notifications/i })).queryByRole("listitem")).not.toBeInTheDocument();
};

describe("StartView: loading, saving and leaving", () => {
  beforeEach(() => {
    isOnline = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => isOnline);
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1152);
    vi.spyOn(console, "error").mockImplementation(() => {});
    document.documentElement.style.fontSize = "16px";
    // Missing in jsdom, called by the toast when it is pressed
    HTMLElement.prototype.setPointerCapture = () => {};
    vi.mocked(loadRemote).mockResolvedValue({ default: FakeWidget });
    account.listeners.clear();
    account.read.mockReset().mockResolvedValue(MEDIUM);
    account.readFromDevice.mockReset().mockImplementation(notOnDevice);
    account.save.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => {
    onlineManager.setOnline(true);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  describe("loading", () => {
    it("shows the arrangement at once, from memory, when Start is opened again", async () => {
      openStart();
      await expectCalendar(3);
      await goToSettings();
      account.read.mockImplementation(never);

      await click("To Start", "link");
      expect(screen.getByRole("region", { name: "Calendar" })).toBeInTheDocument();
      expect(isLoading()).toBe(false);
    });

    it("shows the device's copy at once without a connection, and lets it be edited", async () => {
      await setOnline(false);
      account.read.mockImplementation(never);
      account.readFromDevice.mockResolvedValue(SMALL);
      openStart();

      await expectCalendar(2);
      expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled();
    });

    it("shows the device's copy when the connection drops while loading, or the server cannot be reached", async () => {
      account.read.mockImplementation(never);
      account.readFromDevice.mockResolvedValue(SMALL);
      const { unmount } = openStart();
      expect(await screen.findByRole("status", { name: "Loading..." })).toBeInTheDocument();
      await setOnline(false);
      await expectCalendar(2);
      unmount();

      await setOnline(true);
      account.read.mockRejectedValue(new FirebaseError("unavailable", "Failed to get document from server"));
      openStart();
      await expectCalendar(2);
    });

    it("shows the device's copy after 8 s, and an answer that comes later only when Start is opened again", async () => {
      vi.useFakeTimers();
      account.read.mockImplementation(never);
      account.readFromDevice.mockResolvedValue(SMALL);
      openStart();
      await wait(7_900);
      expect(isLoading()).toBe(true);
      expect(account.readFromDevice).not.toHaveBeenCalled();
      await wait(200);
      vi.useRealTimers();
      await expectCalendar(2);

      await push(LARGE);
      // The same answer again, e.g. after a short break in the connection
      await push(calendarOf(4));
      await expectCalendar(2);

      await goToSettings();
      await click("To Start", "link");
      await expectCalendar(4);
    });

    it("shows at once what another device changes after that late answer", async () => {
      await setOnline(false);
      account.readFromDevice.mockResolvedValue(SMALL);
      openStart();
      await expectCalendar(2);
      await setOnline(true);
      await push(LARGE);
      await expectCalendar(2);

      await push(MEDIUM);
      await expectCalendar(3);
      // Back to what that late answer was
      await push(calendarOf(4));
      await expectCalendar(4);
    });

    it("treats the device's copy as any other arrangement once the server has confirmed it", async () => {
      await setOnline(false);
      account.readFromDevice.mockResolvedValue(SMALL);
      openStart();
      await expectCalendar(2);
      await setOnline(true);
      await push(calendarOf(2));
      await goToSettings();

      await click("To Start", "link");
      await expectCalendar(2);
      await push(LARGE);
      await expectCalendar(4);
    });

    it("keeps an arrangement saved over the device's copy, whatever answer was waiting", async () => {
      await setOnline(false);
      account.readFromDevice.mockResolvedValue(SMALL);
      openStart();
      await expectCalendar(2);
      await push(MEDIUM);
      await click("Edit");
      await resizeTo("Large");
      await click("Done");

      await goToSettings();
      await click("To Start", "link");
      await expectCalendar(4);
    });

    it("shows one message when there is no copy either, and the dashboard once the answer comes", async () => {
      await setOnline(false);
      openStart();
      await expectNothingToShow();

      await click("Try again");
      await expectNothingToShow();
      expect(account.readFromDevice).toHaveBeenCalledTimes(2);

      await setOnline(true);
      await push(MEDIUM);
      await expectCalendar(3);
    });

    it("shows one message when loading failed, and tries again", async () => {
      account.read.mockRejectedValueOnce(new FirebaseError("permission-denied", "Missing or insufficient permissions."));
      account.readFromDevice.mockResolvedValue(SMALL);
      openStart();
      await expectNothingToShow();

      await click("Try again");
      await expectCalendar(3);
    });
  });

  describe("another device", () => {
    it("shows its change at once, but not during editing", async () => {
      openStart();
      await expectCalendar(3);
      await push(SMALL);
      await expectCalendar(2);

      await click("Edit");
      await push(LARGE);
      await expectCalendar(2);
      await click("Cancel");
      await expectCalendar(4);
    });
  });

  describe("saving", () => {
    const saveLarge = async () => {
      await expectCalendar(3);
      await click("Edit");
      await resizeTo("Large");
      await click("Done");
    };

    it("closes edit mode without waiting for the server, and hands an offline edit over to be sent later", async () => {
      account.save.mockImplementation(never);
      openStart();
      await expectCalendar(3);
      await setOnline(false);
      await saveLarge();

      expect(await screen.findByRole("heading", { level: 1, name: "Start" })).toBeInTheDocument();
      await expectCalendar(4);
      expect(account.save).toHaveBeenCalledExactlyOnceWith(LARGE.arrangement);
    });

    it("brings the previous arrangement back when the save is rejected, and tries again", async () => {
      account.save.mockRejectedValueOnce(new FirebaseError("permission-denied", "Missing or insufficient permissions."));
      openStart();
      await saveLarge();

      const message = await screen.findByText("Could not save your dashboard");
      await push(MEDIUM);
      await expectCalendar(3);

      // Without closing the edit mode opened meanwhile
      await click("Edit");
      await click("Try again");
      await waitFor(() => expect(account.save).toHaveBeenCalledTimes(2));
      expect(account.save).toHaveBeenLastCalledWith(LARGE.arrangement);
      await waitFor(() => expect(message).not.toBeInTheDocument());
      expect(screen.getByRole("region", { name: "Editing the dashboard" })).toBeInTheDocument();
      await click("Cancel");
      await expectCalendar(4);
    });

    it("says so again when the second try is rejected at once", async () => {
      account.save.mockRejectedValue(new Error("Rejected"));
      openStart();
      await saveLarge();
      await screen.findByText("Could not save your dashboard");

      await click("Try again");
      await waitFor(() => expect(account.save).toHaveBeenCalledTimes(2));
      // Longer than the pressed message takes to disappear
      await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
      expect(screen.getByText("Could not save your dashboard")).toBeInTheDocument();
    });

    it("does not offer to repeat a rejected save when a newer one is on its way", async () => {
      let rejectFirst = (_error: Error) => {};
      account.save.mockReturnValueOnce(new Promise((_resolve, onReject) => (rejectFirst = onReject))).mockImplementation(never);
      openStart();
      await saveLarge();
      await expectCalendar(4);
      await click("Edit");
      await resizeTo("Small");
      await click("Done");
      await waitFor(() => expect(account.save).toHaveBeenCalledTimes(2));

      await act(async () => {
        rejectFirst(new Error("Rejected"));
        // A message would need a moment to appear
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      expect(screen.queryByText("Could not save your dashboard")).not.toBeInTheDocument();
      await expectCalendar(2);
    });

    it("still loads the dashboard when a save is tried again meanwhile", async () => {
      let reject = (_error: Error) => {};
      account.save.mockReturnValueOnce(new Promise((_resolve, onReject) => (reject = onReject)));
      openStart();
      await saveLarge();
      await goToSettings();
      await act(async () => reject(new Error("Rejected")));
      await screen.findByText("Could not save your dashboard");

      let answer = (_dashboard: DashboardDoc) => {};
      account.read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await click("To Start", "link");
      await click("Try again");
      await waitFor(() => expect(account.save).toHaveBeenCalledTimes(2));
      await act(async () => answer(LARGE));
      await expectCalendar(4);
    });

    it("shows what is really saved also when the rejection comes after leaving Start", async () => {
      let reject = (_error: Error) => {};
      account.save.mockReturnValueOnce(new Promise((_resolve, onReject) => (reject = onReject)));
      openStart();
      await saveLarge();
      await goToSettings();
      await act(async () => reject(new Error("Rejected")));
      expect(await screen.findByText("Could not save your dashboard")).toBeInTheDocument();

      await click("To Start", "link");
      await expectCalendar(3);
    });
  });

  describe("leaving with changes", () => {
    it("asks first: stay keeps the changes, leaving drops them", async () => {
      openStart();
      await expectCalendar(3);
      await click("Edit");
      await resizeTo("Large");

      await click("To Settings", "link");
      await user.click(within(await leaveDialog()).getByRole("button", { name: "Stay on Page" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await expectCalendar(4);

      await click("To Settings", "link");
      await user.click(within(await leaveDialog()).getByRole("button", { name: "Discard Changes" }));
      expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
      expect(account.save).not.toHaveBeenCalled();
      await click("To Start", "link");
      await expectCalendar(3);
    });

    it("shows the browser's warning when the tab is closed, only while there are changes", async () => {
      const closeTab = () => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      };
      openStart();
      await expectCalendar(3);
      await click("Edit");
      expect(closeTab()).toBe(false);
      await resizeTo("Large");
      expect(closeTab()).toBe(true);
      await click("Done");
      expect(closeTab()).toBe(false);
    });

    it("does not ask when nothing changed", async () => {
      openStart();
      await expectCalendar(3);
      await click("Edit");
      await goToSettings();
    });
  });

  it("speaks Polish", async () => {
    account.save.mockRejectedValueOnce(new Error("Rejected"));
    openStart("pl");
    await user.click(await screen.findByRole("button", { name: "Edytuj" }));
    await click("Opcje widżetu Terminarz");
    await user.click(await screen.findByRole("menuitemradio", { name: "Duży" }));
    await click("To Settings", "link");
    const dialog = await screen.findByRole("dialog", { name: "Niezapisane zmiany" });
    await user.click(within(dialog).getByRole("button", { name: "Zostań na stronie" }));
    await click("Gotowe");

    expect(await screen.findByText("Nie udało się zapisać Twojego dashboardu")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Spróbuj ponownie" })).toBeInTheDocument();
  });
});

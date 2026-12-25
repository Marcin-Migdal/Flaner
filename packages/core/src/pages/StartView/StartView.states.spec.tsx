import { loadRemote } from "@module-federation/runtime";
import type { WidgetProps } from "@flaner/shared/types";
import { onlineManager, useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DashboardsApi from "../../api/dashboards";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "./StartView";

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));
// A user who has never edited the dashboard sees the default one
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => Promise.resolve({}),
  // For a Start opened offline
  getDashboardFromDevice: () => {
    const place = (x: number) => ({ phone: { x, y: 0, w: 1, h: 2 }, desktop: { x: 3 * x, y: 0, w: 3, h: 3 } });
    const widgets = ["calendar", "splits"].map((id, index) => ({ id, ...place(index) }));
    return Promise.resolve({ arrangement: { widgets, quickActions: [] } });
  },
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: () => Promise.resolve(),
  dismissWidgets: () => Promise.resolve(),
}));
vi.mock("@flaner/shared/utils", async () => ({ ...(await vi.importActual("@flaner/shared/utils")), logError }));

/** Start with fresh modules (and so with fresh providers): the catalogue keeps each widget's lazy component */
const importStart = async () => {
  vi.resetModules();
  // A second widget next to the Calendar, to see that it keeps working
  vi.doMock("../../widgetRegistry", async () => {
    const actual = await vi.importActual<typeof import("../../widgetRegistry")>("../../widgetRegistry");
    const calendarEntry = actual.WIDGETS.filter(({ id }) => id === "calendar");
    const neighbour = actual.createWidgetEntry({ ...calendarEntry[0], id: "splits", nameKey: "start.title", app: "tools", module: "NeighbourWidget" });
    const widgets = [...calendarEntry, neighbour];
    return { ...actual, WIDGETS: widgets, findWidget: (id: string) => widgets.find((widget) => widget.id === id) };
  });
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { StartView } = await import("./StartView");
  const i18nInstance = createTestI18n({ en: { common: en }, pl: { common: pl } });
  return { i18nInstance, render: () => renderWithProviders(<StartView />, { i18nInstance, user: createMockUser() }) };
};

type WidgetModule = { default: (props: WidgetProps) => React.ReactNode };

/** What the Calendar's module does each time it is asked for; the last answer repeats */
let calendarLoads: (() => Promise<WidgetModule>)[] = [];
const module = (Widget: WidgetModule["default"]) => () => Promise.resolve({ default: Widget });
const broken = () => Promise.reject(new TypeError("Failed to fetch"));

let isOnline = true;
const goOnline = (online: boolean) =>
  act(async () => {
    isOnline = online;
    window.dispatchEvent(new Event(online ? "online" : "offline"));
    await vi.advanceTimersByTimeAsync(20);
  });

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** Lets loads that are ready reach the screen: React and TanStack Query pass them on through short timers */
const settle = async () => {
  await wait(10);
  await wait(10);
};

/** A widget built on a query, as the contract asks: the skeleton without data, a throw when that failed */
const queryWidget = (queryFn: () => Promise<string[]>) =>
  function QueryWidget({ skeleton, isOffline, onHeaderChange }: WidgetProps) {
    const { data, error } = useQuery({
      queryKey: ["items"],
      queryFn,
      staleTime: Infinity,
      meta: { widget: { id: "calendar", remote: "planning" } },
    });
    useEffect(() => onHeaderChange?.({ allCount: 7 }), [onHeaderChange]);
    if (!data && error) throw error;
    if (!data || (isOffline && data.length === 0)) return skeleton;
    return <p>{data.join() || "Nothing here"}</p>;
  };

const renderStart = async (lng = "en") => {
  const { i18nInstance, render } = await importStart();
  void i18nInstance.changeLanguage(lng);
  const view = render();
  await settle();
  return view;
};

const calendar = () => within(screen.getByRole("region", { name: /Calendar|Terminarz/ }));
const hasSkeleton = () => screen.getByRole("region", { name: "Calendar" }).querySelector("[data-slot=skeleton]") !== null;
// Not user-event: its own waiting for timers and the fake clock block each other
const click = async (name: string) => {
  fireEvent.click(calendar().getByRole("button", { name }));
  await settle();
};
const expectNeighbourToWork = () => expect(screen.getByText("Neighbour works")).toBeInTheDocument();

describe("StartView: states of a widget", () => {
  beforeEach(() => {
    logError.mockClear();
    isOnline = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => isOnline);
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1152);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers();
    vi.mocked(loadRemote).mockImplementation((id) => {
      if (id === "tools/NeighbourWidget") return Promise.resolve({ default: () => <p>Neighbour works</p> });
      if (id !== "planning/CalendarWidget") return Promise.resolve({ default: () => null });
      const [load] = calendarLoads.length > 1 ? calendarLoads.splice(0, 1) : calendarLoads;
      return load();
    });
  });
  afterEach(() => {
    onlineManager.setOnline(true);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("says that a widget could not load, and loads its module again on demand", async () => {
    calendarLoads = [broken, module(() => <p>Events</p>)];
    await renderStart();

    expect(calendar().getByText("Could not load")).toBeInTheDocument();
    expectNeighbourToWork();

    await click("Try again");
    expect(calendar().getByText("Events")).toBeInTheDocument();
    expect(calendar().queryByText("Could not load")).not.toBeInTheDocument();
  });

  it("asks for the module again when Start is opened after a failed load", async () => {
    calendarLoads = [broken, module(() => <p>Events</p>)];
    const { render } = await importStart();
    const { unmount } = render();
    await settle();
    expect(calendar().getByText("Could not load")).toBeInTheDocument();
    unmount();

    render();
    await settle();
    expect(calendar().getByText("Events")).toBeInTheDocument();
  });

  it.each([
    ["en", "Try again", "Still could not load", "Refresh the page"],
    ["pl", "Spróbuj ponownie", "Nadal nie udało się wczytać", "Odśwież stronę"],
  ])("offers a refresh of the page after the second failure (%s)", async (lng, retry, message, refresh) => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    calendarLoads = [broken];
    await renderStart(lng);
    await click(retry);

    expect(calendar().getByText(message)).toBeInTheDocument();
    expect(calendar().queryByRole("button", { name: retry })).not.toBeInTheDocument();
    expectNeighbourToWork();
    await click(refresh);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("fetches the data again when that is what failed, and drops the header the widget had set", async () => {
    const queryFn = vi.fn().mockRejectedValueOnce(new Error("unavailable")).mockResolvedValue(["Dinner"]);
    calendarLoads = [module(queryWidget(queryFn))];
    await renderStart();

    expect(calendar().getByText("Could not load")).toBeInTheDocument();
    expect(calendar().queryByRole("link", { name: "All (7)" })).not.toBeInTheDocument();

    await click("Try again");
    expect(calendar().getByText("Dinner")).toBeInTheDocument();
    expect(calendar().getByRole("link", { name: "All (7)" })).toBeInTheDocument();
  });

  it("keeps the last data without a message when refreshing it fails", async () => {
    const queryFn = vi.fn().mockResolvedValueOnce(["Dinner"]).mockRejectedValue(new Error("unavailable"));
    calendarLoads = [module(queryWidget(queryFn))];
    const { queryClient } = await renderStart();

    await act(() => queryClient.refetchQueries({ queryKey: ["items"] }));
    await wait(10_000);

    expect(queryFn).toHaveBeenCalledTimes(2);
    expect(calendar().getByText("Dinner")).toBeInTheDocument();
    expect(calendar().queryByRole("button")).not.toBeInTheDocument();
  });

  it("says after 8 s that loading takes longer than usual, counting the module and its data together, and still shows a late widget", async () => {
    let finishModule = (_module: WidgetModule) => {};
    let finishData = (_items: string[]) => {};
    calendarLoads = [() => new Promise((resolve) => (finishModule = resolve))];
    await renderStart();
    await wait(5000);
    await act(async () => finishModule({ default: queryWidget(() => new Promise((resolve) => (finishData = resolve))) }));
    await wait(2500);
    expect(hasSkeleton()).toBe(true);

    await wait(600);
    expect(calendar().getByText("This is taking longer than usual")).toBeInTheDocument();
    expect(calendar().getByRole("button", { name: "Refresh the page" })).toBeInTheDocument();
    expect(hasSkeleton()).toBe(false);
    expectNeighbourToWork();

    await act(async () => finishData(["Dinner"]));
    await settle();
    expect(calendar().getByText("Dinner")).toBeInTheDocument();
  });

  it("recognises a query paused offline, and loads by itself once the connection is back", async () => {
    let finishModule = (_module: WidgetModule) => {};
    calendarLoads = [() => new Promise((resolve) => (finishModule = resolve))];
    await renderStart();
    await goOnline(false);
    await act(async () => finishModule({ default: queryWidget(() => Promise.resolve(["Dinner"])) }));
    await wait(1000);

    expect(calendar().getByText("Not available offline")).toBeInTheDocument();
    expect(calendar().queryByRole("button")).not.toBeInTheDocument();
    expectNeighbourToWork();
    await wait(60_000);
    expect(calendar().getByText("Not available offline")).toBeInTheDocument();

    await goOnline(true);
    expect(calendar().getByText("Dinner")).toBeInTheDocument();
  });

  it("offline, waits a moment for data saved on the device instead of flashing the message", async () => {
    isOnline = false;
    calendarLoads = [module(queryWidget(() => new Promise((resolve) => setTimeout(() => resolve(["Saved dinner"]), 500))))];
    await renderStart();
    expect(hasSkeleton()).toBe(true);

    await wait(520);
    expect(calendar().getByText("Saved dinner")).toBeInTheDocument();
  });

  it("does not take an empty answer for the truth while offline, and asks again once the connection is back", async () => {
    isOnline = false;
    let answer = (_items: string[]) => {};
    const queryFn = vi.fn().mockResolvedValueOnce([]).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    calendarLoads = [module(queryWidget(queryFn))];
    await renderStart();
    await wait(1000);
    expect(calendar().getByText("Not available offline")).toBeInTheDocument();

    await goOnline(true);
    expect(calendar().queryByText("Nothing here")).not.toBeInTheDocument();
    expect(hasSkeleton()).toBe(true);
    await act(async () => answer(["Dinner"]));
    await settle();
    expect(calendar().getByText("Dinner")).toBeInTheDocument();
  });

  it("keeps saying that there is nothing to show when the connection drops after that was known", async () => {
    calendarLoads = [module(queryWidget(() => Promise.resolve([])))];
    await renderStart();
    expect(calendar().getByText("Nothing here")).toBeInTheDocument();

    await goOnline(false);
    await wait(2000);
    expect(calendar().getByText("Nothing here")).toBeInTheDocument();
  });

  it("offline, says so about a module that failed too, and loads it by itself once the connection is back", async () => {
    isOnline = false;
    calendarLoads = [broken, broken, module(() => <p>Events</p>)];
    await renderStart();
    expect(calendar().getByText("Not available offline")).toBeInTheDocument();
    expect(calendar().queryByRole("button")).not.toBeInTheDocument();

    // The connection's first moments can still fail: that is a first failure, not a second one
    await goOnline(true);
    expect(calendar().getByText("Could not load")).toBeInTheDocument();
    await click("Try again");
    expect(calendar().getByText("Events")).toBeInTheDocument();
  });

  it("reports the failure once, with the widget and its app", async () => {
    calendarLoads = [broken];
    await renderStart();

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith("widget", expect.objectContaining({ name: "RemoteLoadError" }), {
      operation: "calendar",
      tags: { widget: "calendar", remote: "planning" },
    });
  });
});

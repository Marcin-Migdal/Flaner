import { useEffect, useState } from "react";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadRemote } from "@module-federation/runtime";
import type { QuickActionFormProps, WidgetProps } from "@flaner/shared/types";
import type * as DashboardsApi from "../../api/dashboards";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "./StartView";

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

// A user who has never edited the dashboard; the saved one is in StartView.edit.spec.tsx
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => Promise.resolve({}),
  getDashboardFromDevice: () => Promise.reject(new Error("Not on this device")),
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: () => Promise.resolve(),
  dismissWidgets: () => Promise.resolve(),
}));

/** jsdom does no layout: the dashboard is as wide as the test says, and resizing reaches its ResizeObserver */
let dashboardWidth = 1152;
const observers = new Set<() => void>();
class FakeResizeObserver implements ResizeObserver {
  private readonly notify: () => void;
  constructor(callback: ResizeObserverCallback) {
    this.notify = () => callback([], this);
  }
  observe() {
    observers.add(this.notify);
  }
  unobserve() {}
  disconnect() {
    observers.delete(this.notify);
  }
}
const resizeTo = (width: number) =>
  act(() => {
    dashboardWidth = width;
    observers.forEach((notify) => notify());
  });

/** A widget module in place of the remote's: shows what Start gave it and counts its own clicks */
const FakeWidget = ({ size, rows, contentHeight }: WidgetProps) => {
  const [clicks, setClicks] = useState(0);
  return (
    <button type="button" onClick={() => setClicks(clicks + 1)}>
      {`${size}, ${rows} rows, ${contentHeight} rem, ${clicks} clicks`}
    </button>
  );
};

/** What asking for a widget's module does; the widgets next to it stay empty */
const serveModule = (module: string, load: () => Promise<unknown>) =>
  vi.mocked(loadRemote).mockImplementation((id) => (id === module ? load() : Promise.resolve({ default: () => null })));
const serveCalendar = (Widget: (props: WidgetProps) => React.ReactNode) =>
  serveModule("planning/CalendarWidget", () => Promise.resolve({ default: Widget }));
const serveBudget = (Widget: (props: WidgetProps) => React.ReactNode) =>
  serveModule("planning/BudgetSummaryWidget", () => Promise.resolve({ default: Widget }));

// The catalogue keeps each widget's lazy component, so every test starts with a fresh one (and so with fresh providers)
const renderStart = async (lng = "en") => {
  vi.resetModules();
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { StartView } = await import("./StartView");
  const i18n = createTestI18n({ en: { common: en }, pl: { common: pl } });
  void i18n.changeLanguage(lng);
  return renderWithProviders(<StartView />, { i18nInstance: i18n, user: createMockUser() });
};

const calendar = (name = "Calendar") => screen.findByRole("region", { name });

describe("StartView", () => {
  beforeEach(() => {
    dashboardWidth = 1152;
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => dashboardWidth);
    document.documentElement.style.fontSize = "16px";
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 12), toFake: ["Date"] });
    serveCalendar(FakeWidget);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  it.each([
    ["en", "Thursday, 24 December", "Calendar"],
    ["pl", "czwartek, 24 grudnia", "Terminarz"],
  ])("shows the heading with today's date and the default dashboard (%s)", async (lng, date, name) => {
    await renderStart(lng);

    expect(screen.getByRole("heading", { level: 1, name: "Start" })).toBeInTheDocument();
    expect(screen.getByText(date)).toBeInTheDocument();
    expect(within(await calendar(name)).getByRole("link", { name })).toHaveAttribute("href", "/planning/scheduling");
  });

  it("draws only the widgets that exist, each in its own place", async () => {
    await renderStart();

    expect(await screen.findAllByRole("region")).toHaveLength(4);
    expect(screen.getByRole("region", { name: "Waiting for you" })).toHaveStyle({ gridColumn: "1 / span 3", gridRow: "1 / span 3" });
    expect(await calendar()).toHaveStyle({ gridColumn: "4 / span 3", gridRow: "1 / span 3" });
    const splits = screen.getByRole("region", { name: "Splits" });
    expect(splits).toHaveStyle({ gridColumn: "1 / span 3", gridRow: "4 / span 3" });
    expect(within(splits).getByRole("link", { name: "Splits" })).toHaveAttribute("href", "/planning/splits");
    expect(screen.getByRole("region", { name: "Budget" })).toHaveStyle({ gridColumn: "4 / span 3", gridRow: "4 / span 3" });
  });

  it("shows the default quick actions and keeps the dashboard under an open form", async () => {
    const user = userEvent.setup();
    await renderStart();
    const strip = await screen.findByRole("group", { name: "Quick actions" });
    expect(within(strip).getAllByRole("button").map(({ textContent }) => textContent)).toEqual(["Add an expense", "Add an event"]);
    expect(within(strip).getByRole("link", { name: "Add a transaction" })).toBeInTheDocument();
    await screen.findByText("medium, 3 rows, 13 rem, 0 clicks");

    const Form = ({ open }: QuickActionFormProps) => (open ? <div role="dialog" aria-label="Event form" /> : null);
    serveModule("planning/AddEventForm", () => Promise.resolve({ default: Form }));
    await user.click(within(strip).getByRole("button", { name: "Add an event" }));

    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
    expect(screen.getByText("medium, 3 rows, 13 rem, 0 clicks")).toBeInTheDocument();
  });

  it("loads only the widgets' modules and the check of the shown quick actions, not their whole apps", async () => {
    await renderStart();
    await screen.findByText(/^medium/);

    expect(vi.mocked(loadRemote).mock.calls).toEqual([
      ["planning/SplitGroupCheck"],
      ["community/WaitingItems"],
      ["planning/WaitingItems"],
      ["planning/CalendarWidget"],
      ["planning/SplitsWidget"],
      ["planning/BudgetSummaryWidget"],
    ]);
  });

  it("switches to the phone arrangement and back while the window narrows, without restarting the widgets", async () => {
    const user = userEvent.setup();
    await renderStart();
    await user.click(await screen.findByText("medium, 3 rows, 13 rem, 0 clicks"));

    resizeTo(699);
    expect(screen.getByText("small, 2 rows, 6.75 rem, 1 clicks")).toBeInTheDocument();
    expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 1", gridRow: "4 / span 2" });

    resizeTo(700);
    expect(screen.getByText("medium, 3 rows, 13 rem, 1 clicks")).toBeInTheDocument();
  });

  it("stands the widgets in one column on a very narrow screen or with a very large font", async () => {
    dashboardWidth = 279;
    await renderStart();
    expect(await calendar()).toHaveStyle({ gridColumn: "auto", gridRow: "span 2" });

    // 355 px hold 355 / 32 = 11 rem at twice the default font
    resizeTo(355);
    expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 1" });
    document.documentElement.style.fontSize = "32px";
    resizeTo(355);
    expect(await calendar()).toHaveStyle({ gridColumn: "auto" });
  });

  it("scales the desktop threshold with the font size", async () => {
    document.documentElement.style.fontSize = "20px";
    dashboardWidth = 874;
    await renderStart();
    expect(await screen.findByText(/^small/)).toBeInTheDocument();

    resizeTo(875);
    expect(screen.getByText(/^medium/)).toBeInTheDocument();
  });

  it("shows the length of a list that does not fit as a link to the app", async () => {
    serveCalendar(({ onHeaderChange }) => {
      const [isAll, setIsAll] = useState(false);
      useEffect(() => onHeaderChange?.(isAll ? {} : { allCount: 8 }), [isAll, onHeaderChange]);
      return (
        <button type="button" onClick={() => setIsAll(true)}>
          Fit
        </button>
      );
    });
    const user = userEvent.setup();
    await renderStart();

    expect(await screen.findByRole("link", { name: "All (8)" })).toHaveAttribute("href", "/planning/scheduling");
    await user.click(screen.getByRole("button", { name: "Fit" }));
    expect(screen.queryByRole("link", { name: /^All/ })).not.toBeInTheDocument();
  });

  it("shows the button and the menu a widget asks for, and only the edit menu while editing", async () => {
    const hide = vi.fn();
    const lock = vi.fn();
    serveBudget(({ onHeaderChange }) => {
      useEffect(
        () =>
          onHeaderChange?.({
            button: { label: "Hide amounts", icon: <svg />, onSelect: hide },
            menu: [{ label: "Lock budget", icon: <svg />, onSelect: lock }],
          }),
        [onHeaderChange],
      );
      return null;
    });
    const user = userEvent.setup();
    await renderStart();
    const budget = within(await screen.findByRole("region", { name: "Budget" }));

    await user.click(await budget.findByRole("button", { name: "Hide amounts" }));
    expect(hide).toHaveBeenCalledTimes(1);
    await user.click(budget.getByRole("button", { name: "Options of the widget Budget" }));
    expect(screen.getAllByRole("menuitem").map(({ textContent }) => textContent)).toEqual(["Lock budget"]);
    await user.click(screen.getByRole("menuitem", { name: "Lock budget" }));
    expect(lock).toHaveBeenCalledTimes(1);
    // Nothing asked for: no menu
    expect(within(await calendar()).queryByRole("button", { name: /^Options/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(budget.queryByRole("button", { name: "Hide amounts" })).not.toBeInTheDocument();
    await user.click(budget.getByRole("button", { name: "Options of the widget Budget" }));
    expect(screen.getByRole("menuitem", { name: "Remove from dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Lock budget" })).not.toBeInTheDocument();
  });

  it("puts a widget's button into the menu in a one-column widget on a phone", async () => {
    const show = vi.fn();
    serveCalendar(({ onHeaderChange }) => {
      useEffect(() => onHeaderChange?.({ button: { label: "Hide amounts", icon: <svg />, onSelect: show } }), [onHeaderChange]);
      return null;
    });
    dashboardWidth = 342;
    const user = userEvent.setup();
    await renderStart();
    const small = within(await calendar());

    await user.click(await small.findByRole("button", { name: "Options of the widget Calendar" }));
    expect(small.queryByRole("button", { name: "Hide amounts" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Hide amounts" }));
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("shows a skeleton while the widget's module loads and hands it to the widget for its data", async () => {
    let finishLoading: ((module: { default: typeof FakeWidget }) => void) | undefined;
    serveModule("planning/CalendarWidget", () => new Promise((resolve) => (finishLoading = resolve)));
    await renderStart();

    const region = await calendar();
    expect(region.querySelector("[data-slot=skeleton]")).toBeInTheDocument();

    await act(async () => finishLoading?.({ default: ({ skeleton }: WidgetProps) => <div role="group" aria-label="Data">{skeleton}</div> }));
    expect((await screen.findByRole("group", { name: "Data" })).querySelector("[data-slot=skeleton]")).toBeInTheDocument();
  });

  it("survives a widget that throws or cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    serveCalendar(() => {
      throw new Error("Broken widget");
    });
    const { unmount } = await renderStart();
    expect(await screen.findByText("Could not load")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Start" })).toBeInTheDocument();
    unmount();

    serveModule("planning/CalendarWidget", () => Promise.reject(new TypeError("Failed to fetch")));
    await renderStart();
    await waitFor(() => expect(screen.getByText("Could not load")).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute("href", "/planning/scheduling");
  });
});

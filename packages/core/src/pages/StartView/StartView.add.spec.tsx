import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadRemote } from "@module-federation/runtime";
import { MFE_NAMES } from "@flaner/shared/constants";
import type { WidgetProps } from "@flaner/shared/types";
import { Printer } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DashboardsApi from "../../api/dashboards";
import type { DashboardArrangement, DashboardDoc } from "../../api/dashboards";
import type { DashboardWidget } from "../../utils/arrangement";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "@flaner/ui-components";
import "./StartView";

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

/** The account's saved dashboard: what one visit saves, the next one reads */
const account = vi.hoisted(() => ({
  read: vi.fn<() => Promise<DashboardDoc>>(),
  save: vi.fn<(arrangement: DashboardArrangement) => Promise<void>>(),
}));
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => account.read(),
  getDashboardFromDevice: () => Promise.reject(new Error("Not on this device")),
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: (_uid, arrangement) => account.save(arrangement),
  dismissWidgets: () => Promise.resolve(),
}));

/** jsdom does no layout: the dashboard is as wide as the test says */
let dashboardWidth = 1152;
class FakeResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const FakeWidget = ({ size, rows }: WidgetProps) => <p>{`${size}, ${rows} rows`}</p>;

/** Widgets that are not built yet, next to the Calendar, the only real one in these tests */
const EXTRA_WIDGETS = ["Widget A", "Widget B", "Widget C", "Widget D", "Widget E", "Widget F"];
const extraTexts = Object.fromEntries(EXTRA_WIDGETS.map((name) => [name, { name, description: `What ${name} shows` }]));

const widgetAt = (id: string, phone: number[], desktop: number[]): DashboardWidget => {
  const place = ([x, y, w, h]: number[]) => ({ x, y, w, h });
  return { id, phone: place(phone), desktop: place(desktop) };
};
const CALENDAR = widgetAt("calendar", [0, 0, 1, 2], [0, 0, 3, 3]);
/** From a newer version of Flaner */
const UNKNOWN = widgetAt("from-the-future", [0, 4, 2, 6], [0, 5, 6, 8]);
const ARRANGEMENT: DashboardArrangement = { widgets: [CALENDAR, UNKNOWN], quickActions: ["addTransaction"] };
/** The default dashboard, as the spec has it */
const DEFAULT: DashboardArrangement = {
  widgets: [
    widgetAt("waiting", [0, 0, 2, 3], [0, 0, 3, 3]),
    widgetAt("calendar", [0, 3, 1, 2], [3, 0, 3, 3]),
    widgetAt("splits", [1, 3, 1, 2], [0, 3, 3, 3]),
    widgetAt("budget-summary", [0, 5, 2, 3], [3, 3, 3, 3]),
  ],
  quickActions: ["addExpense", "addEvent", "addTransaction"],
};

const openStart = async ({ lng = "en", extraWidgets = EXTRA_WIDGETS } = {}) => {
  vi.resetModules();
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { Toaster } = await import("@flaner/ui-components");
  const { createWidgetEntry, WIDGETS } = await import("../../widgetRegistry");
  const { StartView } = await import("./StartView");
  // The rest of the real catalogue would change these tests with every new widget
  const calendar = WIDGETS.find(({ id }) => id === "calendar");
  if (!calendar) throw new Error("No Calendar in the catalogue");
  WIDGETS.splice(0, WIDGETS.length, calendar);
  for (const name of extraWidgets) {
    const keys = { nameKey: `extra.${name}.name`, descriptionKey: `extra.${name}.description` };
    WIDGETS.push(createWidgetEntry({ ...calendar, ...keys, id: name, Icon: Printer, app: MFE_NAMES.TOOLS, module: name }));
  }
  const i18n = createTestI18n({ en: { common: { ...en, extra: extraTexts } }, pl: { common: { ...pl, extra: extraTexts } } });
  void i18n.changeLanguage(lng);
  const ui = (
    <>
      <StartView />
      <Toaster />
    </>
  );
  return renderWithProviders(ui, { i18nInstance: i18n, user: createMockUser() });
};

const getStyle = window.getComputedStyle.bind(window);
const user = userEvent.setup();
const widget = (name: string) => screen.findByRole("region", { name });
const editBar = () => screen.findByRole("region", { name: "Editing the dashboard" });
const inBar = async (name: string) => within(await editBar()).getByRole("button", { name });
const startEditing = async () => {
  await waitFor(() => expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "Edit" }));
};
const openAddWindow = async () => {
  await user.click(await inBar("Add a widget"));
  return screen.findByRole("dialog", { name: "Add a widget" });
};
const add = async (name: string) => user.click(within(await openAddWindow()).getByRole("button", { name: new RegExp(`^${name}`) }));
const remove = async (name: string) => {
  await user.click(screen.getByRole("button", { name: `Options of the widget ${name}` }));
  await user.click(await screen.findByRole("menuitem", { name: "Remove from dashboard" }));
};

describe("StartView, adding widgets, the default and an empty dashboard", () => {
  /** What the page scrolled to */
  const scrolledTo: Element[] = [];

  beforeEach(() => {
    dashboardWidth = 1152;
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => dashboardWidth);
    document.documentElement.style.fontSize = "16px";
    // Missing in jsdom
    HTMLElement.prototype.setPointerCapture = () => {};
    scrolledTo.length = 0;
    HTMLElement.prototype.scrollIntoView = function () {
      scrolledTo.push(this);
    };
    vi.mocked(loadRemote).mockResolvedValue({ default: FakeWidget });
    let saved: DashboardDoc = { arrangement: ARRANGEMENT };
    account.read.mockReset().mockImplementation(() => Promise.resolve(saved));
    account.save.mockReset().mockImplementation((arrangement) => {
      saved = { ...saved, arrangement };
      return Promise.resolve();
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  it("lists the widgets that are not on the dashboard, each with its name and a sentence", async () => {
    await openStart();
    await startEditing();
    const list = await openAddWindow();

    expect(within(list).getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual(
      EXTRA_WIDGETS.map((name) => `${name}What ${name} shows`),
    );
  });

  it("adds the picked widget at the end of both grids, scrolls to it, and shows it on the next visit", async () => {
    const { unmount } = await openStart();
    await startEditing();
    await add("Widget B");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const added = await widget("Widget B");
    // Below the Calendar: the widget this version does not know is not in the way
    expect(added).toHaveStyle({ gridColumn: "1 / span 3", gridRow: "4 / span 3" });
    await waitFor(() => expect(scrolledTo).toEqual([added]));
    expect(added).toHaveFocus();

    await user.click(await inBar("Done"));
    await waitFor(() => expect(account.save).toHaveBeenCalledOnce());
    expect(account.save).toHaveBeenCalledWith({
      ...ARRANGEMENT,
      // The new one took the unknown one's place, so that one goes behind it (#423)
      widgets: [CALENDAR, widgetAt("Widget B", [0, 2, 2, 3], [0, 3, 3, 3]), UNKNOWN],
    });
    unmount();

    await openStart();
    expect(await widget("Widget B")).toBeInTheDocument();
  });

  it("takes an added widget back with Undo and offers it again", async () => {
    await openStart();
    await startEditing();
    await add("Widget B");
    await widget("Widget B");
    await user.click(await inBar("Undo"));

    expect(screen.queryByRole("region", { name: "Widget B" })).not.toBeInTheDocument();
    expect(within(await openAddWindow()).getByRole("button", { name: /^Widget B/ })).toBeInTheDocument();
  });

  it("says that everything is added, and gives the focus back when closed", async () => {
    await openStart({ extraWidgets: [] });
    await startEditing();
    const list = await openAddWindow();

    expect(within(list).getByText("All widgets are already on the dashboard")).toBeInTheDocument();
    expect(within(list).queryByRole("listitem")).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(async () => expect(await inBar("Add a widget")).toHaveFocus());
    expect(await inBar("Undo")).toBeDisabled();
  });

  it("restores the default widgets and quick actions on both grids as one step", async () => {
    await openStart();
    await startEditing();
    await add("Widget B");
    await widget("Widget B");
    expect(screen.getByText("Changes the widgets and quick actions, on the phone and on the computer.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore default" }));

    expect(await widget("Calendar")).toHaveStyle({ gridColumn: "4 / span 3" });
    expect(screen.queryByRole("region", { name: "Widget B" })).not.toBeInTheDocument();
    // Not a removal, although a widget is gone
    expect(screen.queryByText(/^Removed/)).not.toBeInTheDocument();

    await user.click(await inBar("Undo"));
    expect(await widget("Widget B")).toBeInTheDocument();
    expect(await widget("Calendar")).toHaveStyle({ gridColumn: "1 / span 3" });

    await user.click(screen.getByRole("button", { name: "Restore default" }));
    await user.click(await inBar("Done"));
    await waitFor(() => expect(account.save).toHaveBeenCalledWith(DEFAULT));
  });

  it("keeps the focus on Restore default when it is the first step", async () => {
    await openStart();
    await startEditing();
    await user.click(screen.getByRole("button", { name: "Restore default" }));

    expect(await inBar("Undo")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Restore default" })).toHaveFocus();
  });

  it("adds one widget on a fast double click, while the window is closing", async () => {
    await openStart();
    // jsdom has no animations: the window stays for its closing one, as in a browser
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const style = getStyle(element);
      const isClosing = element.getAttribute("data-state") === "closed";
      return Object.assign(Object.create(style), { animationName: isClosing ? "exit" : "none", display: "block" });
    });
    await startEditing();
    const list = await openAddWindow();
    await user.click(within(list).getByRole("button", { name: /^Widget A/ }));

    // The rows stay as they were, so another one does not slide under the pointer
    const rows = within(list).getAllByRole("button", { name: /^Widget/ });
    expect(rows).toHaveLength(EXTRA_WIDGETS.length);
    for (const row of rows) row.click();
    expect(document.querySelectorAll("[data-widget]")).toHaveLength(2);
  });

  it("offers to restore the default only while editing", async () => {
    await openStart();
    await widget("Calendar");

    expect(screen.queryByRole("button", { name: "Restore default" })).not.toBeInTheDocument();
  });

  it("keeps an emptied dashboard empty after Done, and adds a widget to it from there", async () => {
    const { unmount } = await openStart();
    await startEditing();
    await remove("Calendar");
    await user.click(await inBar("Done"));
    await waitFor(() => expect(account.save).toHaveBeenCalledWith({ ...ARRANGEMENT, widgets: [UNKNOWN] }));
    unmount();

    await openStart();
    expect(await screen.findByRole("heading", { name: "You have no widgets here" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Calendar" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Quick actions" })).toBeInTheDocument();

    // Opens edit mode together with the list
    await user.click(screen.getByRole("button", { name: "Add a widget" }));
    const list = await screen.findByRole("dialog", { name: "Add a widget" });
    await user.click(within(list).getByRole("button", { name: /^Calendar/ }));

    expect(await widget("Calendar")).toHaveStyle({ gridColumn: "1 / span 3", gridRow: "1 / span 3" });
    expect(await inBar("Undo")).toBeEnabled();
  });

  it("offers no adding on an empty dashboard in the single column, which cannot be edited", async () => {
    dashboardWidth = 279;
    account.read.mockResolvedValue({ arrangement: { widgets: [], quickActions: [] } });
    await openStart();

    expect(await screen.findByRole("heading", { name: "You have no widgets here" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a widget" })).not.toBeInTheDocument();
  });

  it("speaks Polish", async () => {
    await openStart({ lng: "pl" });
    await user.click(await screen.findByRole("button", { name: "Edytuj" }));

    expect(screen.getByRole("button", { name: "Przywróć domyślny" })).toBeInTheDocument();
    expect(screen.getByText("Zmieni widżety i szybkie akcje, na telefonie i na komputerze.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dodaj widżet" }));
    expect(await screen.findByRole("dialog", { name: "Dodaj widżet" })).toBeInTheDocument();
  });
});

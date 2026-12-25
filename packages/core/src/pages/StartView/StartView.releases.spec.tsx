import { loadRemote } from "@module-federation/runtime";
import type { WidgetProps } from "@flaner/shared/types";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DashboardsApi from "../../api/dashboards";
import type { DashboardArrangement, DashboardDoc } from "../../api/dashboards";
import type { DashboardWidget, WidgetSizes } from "../../utils/arrangement";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "@flaner/ui-components";
import "./StartView";

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

/** The account's saved dashboard: what one visit saves, the next one reads, on any device */
const account = vi.hoisted(() => ({
  read: vi.fn<() => Promise<DashboardDoc>>(),
  save: vi.fn<(arrangement: DashboardArrangement) => Promise<void>>(),
  dismiss: vi.fn<(ids: string[]) => Promise<void>>(),
}));
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => account.read(),
  getDashboardFromDevice: () => Promise.reject(new Error("Not on this device")),
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: (_uid, arrangement) => account.save(arrangement),
  dismissWidgets: (_uid, ids) => account.dismiss(ids),
}));

/** jsdom does no layout: the dashboard is as wide as the test says */
let dashboardWidth = 1152;
class FakeResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const FakeWidget = ({ size, rows }: WidgetProps) => <p>{`${size}, ${rows} rows`}</p>;

/** Made-up widgets of later releases; the only real one in these tests is the Calendar, from the first release */
const NAMES = {
  en: { shopping: "Shopping", tasks: "Task list", recipes: "Recipes" },
  pl: { shopping: "Zakupy", tasks: "Lista zadań", recipes: "Przepisy" },
};
const getTexts = (names: Record<string, string>) =>
  Object.fromEntries(Object.entries(names).map(([id, name]) => [id, { name, description: `What ${name} shows` }]));

type FakeRelease = { id: string; addedAt: string; sizes?: WidgetSizes };
const SHOPPING: FakeRelease = { id: "shopping", addedAt: "2027-03-01" };
const TASKS: FakeRelease = { id: "tasks", addedAt: "2027-06-01" };
const RECIPES: FakeRelease = { id: "recipes", addedAt: "2027-06-01" };

const widgetAt = (id: string, phone: number[], desktop: number[]): DashboardWidget => {
  const place = ([x, y, w, h]: number[]) => ({ x, y, w, h });
  return { id, phone: place(phone), desktop: place(desktop) };
};
const CALENDAR = widgetAt("calendar", [0, 0, 1, 2], [0, 0, 3, 3]);
const SHOPPING_AT = widgetAt("shopping", [0, 2, 2, 3], [3, 0, 3, 3]);
const SECOND_DEFAULT: DashboardArrangement = { widgets: [CALENDAR, SHOPPING_AT], quickActions: ["addEvent"] };

type Release = {
  lng?: "en" | "pl";
  /** When the account was created */
  createdAt?: string;
  /** The widgets this version has next to the Calendar */
  widgets?: FakeRelease[];
  calendarSizes?: WidgetSizes;
  withdrawn?: string[];
  /** The day a second default dashboard was released */
  secondDefaultSince?: string;
};

/** Opens Start in a version of Flaner with a made-up catalogue */
const openStart = async ({
  lng = "en",
  createdAt = "2026-01-01T10:00:00.000Z",
  widgets = [],
  calendarSizes,
  withdrawn = [],
  secondDefaultSince,
}: Release = {}) => {
  vi.resetModules();
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { Toaster } = await import("@flaner/ui-components");
  const { createWidgetEntry, DEFAULT_DASHBOARDS, WIDGETS, WITHDRAWN_WIDGETS } = await import("../../widgetRegistry");
  const { StartView } = await import("./StartView");
  const calendar = WIDGETS.find(({ id }) => id === "calendar");
  if (!calendar) throw new Error("No Calendar in the catalogue");
  WIDGETS.splice(0, WIDGETS.length, createWidgetEntry({ ...calendar, sizes: calendarSizes ?? calendar.sizes }));
  for (const { id, addedAt, sizes = calendar.sizes } of widgets) {
    const keys = { nameKey: `later.${id}.name`, descriptionKey: `later.${id}.description` };
    WIDGETS.push(createWidgetEntry({ ...calendar, ...keys, id, addedAt, sizes }));
  }
  WITHDRAWN_WIDGETS.push(...withdrawn);
  if (secondDefaultSince) DEFAULT_DASHBOARDS.push({ since: secondDefaultSince, arrangement: SECOND_DEFAULT });

  const i18n = createTestI18n({
    en: { common: { ...en, later: getTexts(NAMES.en) } },
    pl: { common: { ...pl, later: getTexts(NAMES.pl) } },
  });
  void i18n.changeLanguage(lng);
  const ui = (
    <>
      <StartView />
      <Toaster />
    </>
  );
  return renderWithProviders(ui, { i18nInstance: i18n, user: createMockUser({ accountCreatedAt: createdAt }) });
};

const user = userEvent.setup();
const widget = (name: string) => screen.findByRole("region", { name });
const announcement = () => screen.findByRole("group", { name: /^New widget/ });
const queryAnnouncement = () => screen.queryByRole("group", { name: /^New widget/ });
const editBar = () => screen.findByRole("region", { name: "Editing the dashboard" });
const inBar = async (name: string) => within(await editBar()).getByRole("button", { name });
const removeInMenu = async (name: string) => {
  await user.click(screen.getByRole("button", { name: `Options of the widget ${name}` }));
  await user.click(await screen.findByRole("menuitem", { name: "Remove from dashboard" }));
};

describe("StartView between releases", () => {
  let saved: DashboardDoc;

  beforeEach(() => {
    dashboardWidth = 1152;
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => dashboardWidth);
    document.documentElement.style.fontSize = "16px";
    // Missing in jsdom
    HTMLElement.prototype.setPointerCapture = () => {};
    HTMLElement.prototype.scrollIntoView = () => {};
    vi.mocked(loadRemote).mockResolvedValue({ default: FakeWidget });
    saved = { arrangement: { widgets: [CALENDAR], quickActions: [] } };
    account.read.mockReset().mockImplementation(() => Promise.resolve(saved));
    account.save.mockReset().mockImplementation((arrangement) => {
      saved = { ...saved, arrangement };
      return Promise.resolve();
    });
    account.dismiss.mockReset().mockImplementation((ids) => {
      saved = { ...saved, dismissedWidgets: [...(saved.dismissedWidgets ?? []), ...ids] };
      return Promise.resolve();
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  describe("the announcement of new widgets", () => {
    it("names a widget added after the account was created", async () => {
      await openStart({ widgets: [SHOPPING] });

      expect(await announcement()).toHaveAccessibleName("New widget: Shopping");
    });

    it("names several in one line", async () => {
      await openStart({ widgets: [SHOPPING, TASKS, RECIPES] });

      expect(await announcement()).toHaveAccessibleName("New widgets: Shopping, Task list, Recipes");
    });

    it("leaves out the ones on the dashboard and the ones older than the account", async () => {
      saved = { arrangement: { widgets: [CALENDAR, { ...SHOPPING_AT, id: "tasks" }], quickActions: [] } };
      await openStart({ widgets: [SHOPPING, TASKS, RECIPES], createdAt: "2027-04-01T10:00:00.000Z" });

      expect(await announcement()).toHaveAccessibleName("New widget: Recipes");
    });

    it("never names the widgets of the first release, whatever their date", async () => {
      const later = ["waiting", "splits", "spooler", "budget-summary", "budget-transactions", "budget-planner"];
      await openStart({ widgets: later.map((id) => ({ id, addedAt: "2099-01-01" })) });
      await widget("Calendar");

      expect(queryAnnouncement()).not.toBeInTheDocument();
    });

    it("goes away for good with ✕, which saves only the dismissed ids, and gives the focus to Edit", async () => {
      const { unmount } = await openStart({ widgets: [SHOPPING, TASKS] });
      await user.click(within(await announcement()).getByRole("button", { name: "Don't show again" }));

      expect(queryAnnouncement()).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus();
      expect(account.dismiss).toHaveBeenCalledExactlyOnceWith(["shopping", "tasks"]);
      expect(account.save).not.toHaveBeenCalled();
      unmount();

      // Another device, and a release later
      await openStart({ widgets: [SHOPPING, TASKS, RECIPES] });
      expect(await announcement()).toHaveAccessibleName("New widget: Recipes");
    });

    it("comes back when dismissing it was rejected", async () => {
      account.dismiss.mockRejectedValue(new Error("rejected"));
      await openStart({ widgets: [SHOPPING] });
      await user.click(within(await announcement()).getByRole("button", { name: "Don't show again" }));

      expect(await announcement()).toBeInTheDocument();
    });

    it("opens the list of widgets with Add, where the announced ones have a badge, and does not come back", async () => {
      saved = { arrangement: { widgets: [CALENDAR], quickActions: [] }, dismissedWidgets: ["tasks"] };
      await openStart({ widgets: [SHOPPING, TASKS] });
      await user.click(within(await announcement()).getByRole("button", { name: "Add" }));

      const list = await screen.findByRole("dialog", { name: "Add a widget" });
      expect(within(list).getByRole("button", { name: /^Shopping/ })).toHaveTextContent("New");
      expect(within(list).getByRole("button", { name: /^Task list/ })).not.toHaveTextContent("New");
      expect(account.dismiss).toHaveBeenCalledExactlyOnceWith(["shopping"]);

      await user.click(within(list).getByRole("button", { name: /^Shopping/ }));
      expect(await widget("Shopping")).toBeInTheDocument();
      await user.click(await inBar("Cancel"));
      expect(queryAnnouncement()).not.toBeInTheDocument();
    });

    it("goes away also when edit mode opens with Edit, and keeps the badge there", async () => {
      await openStart({ widgets: [SHOPPING] });
      await announcement();
      await user.click(screen.getByRole("button", { name: "Edit" }));

      expect(queryAnnouncement()).not.toBeInTheDocument();
      expect(account.dismiss).toHaveBeenCalledExactlyOnceWith(["shopping"]);
      await user.click(await inBar("Add a widget"));
      expect(await screen.findByRole("button", { name: /^Shopping/ })).toHaveTextContent("New");
    });

    it("writes nothing when edit mode opens without an announcement", async () => {
      await openStart();
      await widget("Calendar");
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await editBar();

      expect(account.dismiss).not.toHaveBeenCalled();
    });

    it("waits until the dashboard is known, and does not show where nothing can be added", async () => {
      account.read.mockReturnValue(new Promise(() => {}));
      const { unmount } = await openStart({ widgets: [SHOPPING] });
      await screen.findByRole("status", { name: "Loading..." });
      expect(queryAnnouncement()).not.toBeInTheDocument();
      unmount();

      account.read.mockResolvedValue(saved);
      dashboardWidth = 279;
      await openStart({ widgets: [SHOPPING] });
      await widget("Calendar");
      expect(queryAnnouncement()).not.toBeInTheDocument();
    });

    it("speaks Polish", async () => {
      await openStart({ lng: "pl", widgets: [SHOPPING, TASKS] });

      const line = await screen.findByRole("group", { name: "Nowe widżety: Zakupy, Lista zadań" });
      expect(within(line).getByRole("button", { name: "Nie pokazuj więcej" })).toBeInTheDocument();
      await user.click(within(line).getByRole("button", { name: "Dodaj" }));
      expect(await screen.findByRole("button", { name: /^Zakupy/ })).toHaveTextContent("Nowy");
    });
  });

  describe("the default dashboard", () => {
    const release = { widgets: [SHOPPING], secondDefaultSince: "2027-03-01" };

    it("stays the same for a user who never edited it, who gets an announcement", async () => {
      saved = {};
      await openStart(release);

      // Where the first default has it
      expect(await widget("Calendar")).toHaveStyle({ gridColumn: "4 / span 3" });
      expect(screen.queryByRole("region", { name: "Shopping" })).not.toBeInTheDocument();
      expect(await announcement()).toHaveAccessibleName("New widget: Shopping");
    });

    it("is the newest one for an account created after the release, without an announcement", async () => {
      saved = {};
      await openStart({ ...release, createdAt: "2027-03-02T10:00:00.000Z" });

      expect(await widget("Shopping")).toHaveStyle({ gridColumn: "4 / span 3" });
      expect(await widget("Calendar")).toHaveStyle({ gridColumn: "1 / span 3" });
      expect(queryAnnouncement()).not.toBeInTheDocument();
    });

    it("stays the same after the announcement is dismissed, which is not an edit", async () => {
      saved = { dismissedWidgets: ["shopping"] };
      await openStart(release);

      expect(await widget("Calendar")).toHaveStyle({ gridColumn: "4 / span 3" });
    });

    it("is the newest one after Restore default, also for an older account", async () => {
      await openStart(release);
      await widget("Calendar");
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.click(screen.getByRole("button", { name: "Restore default" }));

      expect(await widget("Shopping")).toHaveStyle({ gridColumn: "4 / span 3" });
      await user.click(await inBar("Done"));
      await waitFor(() => expect(account.save).toHaveBeenCalledWith(SECOND_DEFAULT));
    });
  });

  describe("a saved dashboard", () => {
    it("shows a widget in the nearest size it allows now, moves the neighbour down and saves both with Done", async () => {
      saved = { arrangement: { widgets: [CALENDAR, SHOPPING_AT], quickActions: [] } };
      const calendarSizes: WidgetSizes = {
        phone: { columns: { min: 2, max: 2 }, rows: { min: 3, max: 6 } },
        desktop: { columns: { min: 4, max: 4 }, rows: { min: 2, max: 8 } },
      };
      await openStart({ widgets: [SHOPPING], calendarSizes });

      const calendar = await widget("Calendar");
      expect(calendar).toHaveStyle({ gridColumn: "1 / span 4", gridRow: "1 / span 3" });
      expect(await within(calendar).findByText("large, 3 rows")).toBeInTheDocument();
      expect(await widget("Shopping")).toHaveStyle({ gridColumn: "4 / span 3", gridRow: "4 / span 3" });

      // Only shown so far: Done without a change saves nothing
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.click(await inBar("Done"));
      expect(account.save).not.toHaveBeenCalled();

      await user.click(await screen.findByRole("button", { name: "Edit" }));
      await removeInMenu("Shopping");
      await user.click(await inBar("Done"));
      await waitFor(() =>
        expect(account.save).toHaveBeenCalledWith({ widgets: [widgetAt("calendar", [0, 0, 2, 3], [0, 0, 4, 3])], quickActions: [] }),
      );
    });

    it("drops a withdrawn widget at once, and from the data with the next Done", async () => {
      saved = { arrangement: { widgets: [CALENDAR, widgetAt("retired", [0, 2, 2, 3], [3, 0, 3, 3])], quickActions: [] } };
      await openStart({ widgets: [SHOPPING], withdrawn: ["retired"] });
      await widget("Calendar");
      expect(account.save).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.click(await inBar("Add a widget"));
      await user.click(await screen.findByRole("button", { name: /^Shopping/ }));
      await user.click(await inBar("Done"));
      await waitFor(() =>
        expect(account.save).toHaveBeenCalledWith({
          widgets: [CALENDAR, widgetAt("shopping", [0, 2, 2, 3], [0, 3, 3, 3])],
          quickActions: [],
        }),
      );
    });

    it("is empty when only a withdrawn widget is left", async () => {
      saved = { arrangement: { widgets: [widgetAt("calendar", [0, 0, 1, 2], [0, 0, 3, 3])], quickActions: [] } };
      await openStart({ withdrawn: ["calendar"] });

      expect(await screen.findByRole("heading", { name: "You have no widgets here" })).toBeInTheDocument();
    });

    it("keeps an unknown widget, and puts it at the end once it is known and its place is taken", async () => {
      // Before the Calendar in the data, and right below it on the dashboard
      const UNKNOWN = widgetAt("shopping", [0, 2, 2, 3], [0, 3, 3, 3]);
      saved = { arrangement: { widgets: [UNKNOWN, CALENDAR], quickActions: [] } };
      const { unmount } = await openStart();
      await widget("Calendar");
      expect(screen.queryByRole("region", { name: "Shopping" })).not.toBeInTheDocument();

      // Grows over the unknown one's place on the desktop only
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.click(screen.getByRole("button", { name: "Options of the widget Calendar" }));
      await user.click(await screen.findByRole("menuitem", { name: "One row higher" }));
      await user.keyboard("{Escape}");
      await user.click(await inBar("Done"));
      const grown = widgetAt("calendar", [0, 0, 1, 2], [0, 0, 3, 4]);
      await waitFor(() => expect(account.save).toHaveBeenCalledWith({ widgets: [grown, UNKNOWN], quickActions: [] }));
      unmount();

      const { unmount: closeDesktop } = await openStart({ widgets: [SHOPPING] });
      expect(await widget("Shopping")).toHaveStyle({ gridColumn: "1 / span 3", gridRow: "5 / span 3" });
      expect(await widget("Calendar")).toHaveStyle({ gridRow: "1 / span 4" });
      expect(queryAnnouncement()).not.toBeInTheDocument();
      closeDesktop();

      // Nobody took its place on the phone
      dashboardWidth = 375;
      await openStart({ widgets: [SHOPPING] });
      expect(await widget("Shopping")).toHaveStyle({ gridColumn: "1 / span 2", gridRow: "3 / span 3" });
    });
  });
});

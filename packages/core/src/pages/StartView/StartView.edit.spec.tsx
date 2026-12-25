import { useState } from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadRemote } from "@module-federation/runtime";
import type { WidgetProps } from "@flaner/shared/types";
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

/** The account's saved dashboard: what one visit saves, the next one (or another device) reads */
const account = vi.hoisted(() => ({
  read: vi.fn<() => Promise<DashboardDoc>>(),
  save: vi.fn<(arrangement: DashboardArrangement) => Promise<void>>(),
}));
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => account.read(),
  getDashboardFromDevice: () => Promise.reject(new Error("Not on this device")),
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: (_uid, arrangement) => account.save(arrangement),
}));

/** jsdom does no layout: the dashboard is as wide as the test says */
let dashboardWidth = 1152;
class FakeResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** A widget module in place of the remote's: counts its own clicks, so a restarted widget shows */
const FakeWidget = ({ size, rows }: WidgetProps) => {
  const [clicks, setClicks] = useState(0);
  return (
    <button type="button" onClick={() => setClicks(clicks + 1)}>
      {`${size}, ${rows} rows, ${clicks} clicks`}
    </button>
  );
};

const calendarAt = (phone: number[], desktop: number[]): DashboardWidget => {
  const place = ([x, y, w, h]: number[]) => ({ x, y, w, h });
  return { id: "calendar", phone: place(phone), desktop: place(desktop) };
};
/** From a newer version of Flaner */
const UNKNOWN: DashboardWidget = { ...calendarAt([1, 0, 1, 2], [3, 0, 3, 3]), id: "from-the-future" };
const ARRANGEMENT: DashboardArrangement = {
  widgets: [calendarAt([0, 0, 1, 2], [0, 0, 3, 3]), UNKNOWN],
  quickActions: ["addEvent", "from-the-future"],
};

const openStart = async (lng = "en") => {
  vi.resetModules();
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { Toaster } = await import("@flaner/ui-components");
  const { StartView } = await import("./StartView");
  const i18n = createTestI18n({ en: { common: en }, pl: { common: pl } });
  void i18n.changeLanguage(lng);
  const ui = (
    <>
      <StartView />
      <Toaster />
    </>
  );
  return renderWithProviders(ui, { i18nInstance: i18n, user: createMockUser() });
};

const calendar = () => screen.findByRole("region", { name: "Calendar" });
const button = (name: string) => screen.getByRole("button", { name });
const user = userEvent.setup();

const startEditing = async () => {
  await calendar();
  await user.click(button("Edit"));
};
const openMenu = () => user.click(button("Options of the widget Calendar"));
const choose = async (name: string, role: "menuitem" | "menuitemradio" = "menuitem") => {
  await openMenu();
  await user.click(await screen.findByRole(role, { name }));
};
const resizeTo = (name: string) => choose(name, "menuitemradio");

describe("StartView, the saved dashboard and edit mode", () => {
  beforeEach(() => {
    dashboardWidth = 1152;
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => dashboardWidth);
    document.documentElement.style.fontSize = "16px";
    // Missing in jsdom, called by the toast when it is pressed
    HTMLElement.prototype.setPointerCapture = () => {};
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

  it("shows skeletons until the saved arrangement is known, and never the default", async () => {
    let answer: ((dashboard: DashboardDoc) => void) | undefined;
    account.read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await openStart();

    expect(await screen.findByRole("status", { name: "Loading..." })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Calendar" })).not.toBeInTheDocument();
    expect(button("Edit")).toBeDisabled();

    answer?.({ arrangement: ARRANGEMENT });
    expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 3", gridRow: "1 / span 3" });
    expect(screen.queryByRole("status", { name: "Loading..." })).not.toBeInTheDocument();
  });

  it("shows the default to a user who has never edited", async () => {
    account.read.mockResolvedValue({ dismissedWidgets: ["shopping"] });
    await openStart();

    expect(await calendar()).toHaveStyle({ gridColumn: "4 / span 3" });
  });

  it("says that the dashboard could not be loaded, without the default and without Edit, and tries again", async () => {
    account.read.mockRejectedValueOnce(new Error("No connection"));
    await openStart();

    expect(await screen.findByText("Could not load your dashboard")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Calendar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Quick actions" })).not.toBeInTheDocument();

    await user.click(button("Try again"));
    expect(await calendar()).toBeInTheDocument();
  });

  it("shows the saved quick actions once they are known, and hides the strip while editing", async () => {
    let answer: ((dashboard: DashboardDoc) => void) | undefined;
    account.read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await openStart();
    await screen.findByRole("status", { name: "Loading..." });
    expect(screen.queryByRole("group", { name: "Quick actions" })).not.toBeInTheDocument();

    answer?.({ arrangement: { ...ARRANGEMENT, quickActions: ["addTransaction", "from-the-future"] } });
    const strip = await screen.findByRole("group", { name: "Quick actions" });
    expect(within(strip).getByRole("link", { name: "Add a transaction" })).toBeInTheDocument();
    expect(within(strip).queryByRole("button", { name: "Add an event" })).not.toBeInTheDocument();

    await startEditing();
    expect(strip).not.toBeInTheDocument();
    await user.click(button("Cancel"));
    expect(screen.getByRole("group", { name: "Quick actions" })).toBeInTheDocument();
  });

  it("puts the edit bar in place of the heading and switches the widgets off without restarting them", async () => {
    await openStart();
    await user.click(await screen.findByText("medium, 3 rows, 0 clicks"));
    await startEditing();

    expect(screen.queryByRole("heading", { level: 1, name: "Start" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Editing the dashboard" })).toHaveFocus();
    expect(screen.getByText("medium, 3 rows, 1 clicks").closest("[inert]")).toBeInTheDocument();
    expect(within(await calendar()).queryByRole("link")).not.toBeInTheDocument();
    expect(button("Undo")).toBeDisabled();

    await user.click(button("Cancel"));
    expect(screen.getByText("medium, 3 rows, 1 clicks").closest("[inert]")).toBeNull();
    expect(within(await calendar()).getByRole("link", { name: "Calendar" })).toBeInTheDocument();
    expect(button("Edit")).toHaveFocus();
  });

  it.each([
    ["desktop", 1152, ["Small", "Medium", "Large"], "Medium"],
    ["phone", 375, ["Small", "Large"], "Small"],
  ])("offers the sizes of the %s grid and marks the current one", async (_grid, width, sizes, current) => {
    dashboardWidth = width;
    await openStart();
    await startEditing();
    await openMenu();

    const options = await screen.findAllByRole("menuitemradio");
    expect(options.map((option) => option.textContent)).toEqual(sizes);
    expect(screen.getByRole("menuitemradio", { checked: true })).toHaveTextContent(current);
  });

  it("changes the height row by row within the widget's limits, with the menu left open", async () => {
    await openStart();
    await startEditing();
    await openMenu();

    await user.click(await screen.findByRole("menuitem", { name: "One row lower" }));
    expect(screen.getByText("Height: 2")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "One row lower" })).toHaveAttribute("aria-disabled", "true");

    for (let rows = 3; rows <= 8; rows++) await user.click(screen.getByRole("menuitem", { name: "One row higher" }));
    expect(screen.getByText("Height: 8")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "One row higher" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("medium, 8 rows, 0 clicks")).toBeInTheDocument();
  });

  it("saves the whole arrangement once with Done, incl. what this version does not know, and shows it on the next visit", async () => {
    const { unmount } = await openStart();
    await startEditing();
    await resizeTo("Large");
    await choose("One row higher");
    await user.keyboard("{Escape}");
    expect(account.save).not.toHaveBeenCalled();

    await user.click(button("Done"));
    expect(await screen.findByRole("heading", { level: 1, name: "Start" })).toBeInTheDocument();
    expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 4", gridRow: "1 / span 4" });
    expect(account.save.mock.calls).toEqual([
      [{ widgets: [calendarAt([0, 0, 1, 2], [0, 0, 4, 4]), UNKNOWN], quickActions: ["addEvent", "from-the-future"] }],
    ]);
    unmount();

    await openStart();
    expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 4", gridRow: "1 / span 4" });
  });

  it("saves nothing when nothing changed, also after a change and its opposite", async () => {
    await openStart();
    await startEditing();
    await user.click(button("Done"));
    await startEditing();
    await resizeTo("Large");
    await resizeTo("Medium");
    await user.click(button("Done"));

    expect(await screen.findByRole("heading", { level: 1, name: "Start" })).toBeInTheDocument();
    expect(account.save).not.toHaveBeenCalled();
  });

  it("takes back one step with Undo and all of them with Cancel", async () => {
    await openStart();
    await startEditing();
    // The current size again is not a step
    await resizeTo("Medium");
    expect(button("Undo")).toBeDisabled();
    await resizeTo("Large");
    await resizeTo("Small");

    await user.click(button("Undo"));
    expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 4" });
    // The last step taken back disables the button that had the focus
    await user.click(button("Undo"));
    expect(screen.getByRole("region", { name: "Editing the dashboard" })).toHaveFocus();
    await resizeTo("Small");
    await user.click(button("Cancel"));

    expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 3" });
    expect(account.save).not.toHaveBeenCalled();
  });

  it("removes a widget from both grids and offers to undo it", async () => {
    await openStart();
    await startEditing();
    await choose("Remove from dashboard");

    expect(await screen.findByText("Removed: Calendar")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Calendar" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "You have no widgets here" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Editing the dashboard" })).toHaveFocus();

    const notification = screen.getByText("Removed: Calendar").closest("li");
    if (!notification) throw new Error("No notification");
    await user.click(within(notification).getByRole("button", { name: "Undo" }));
    expect(await calendar()).toBeInTheDocument();

    await choose("Remove from dashboard");
    await user.click(button("Done"));
    await waitFor(() => expect(account.save).toHaveBeenCalledWith({ ...ARRANGEMENT, widgets: [UNKNOWN] }));
  });

  it("brings the saved arrangement back when the save is rejected", async () => {
    account.save.mockRejectedValue(new Error("Rejected"));
    await openStart();
    await startEditing();
    await resizeTo("Large");
    await user.click(button("Done"));

    await waitFor(() => expect(account.read).toHaveBeenCalledTimes(2));
    await waitFor(async () => expect(await calendar()).toHaveStyle({ gridColumn: "1 / span 3" }));
  });

  it("offers no editing in the single column", async () => {
    dashboardWidth = 279;
    await openStart();

    expect(await calendar()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("speaks Polish", async () => {
    await openStart("pl");
    await user.click(await screen.findByRole("button", { name: "Edytuj" }));
    await user.click(button("Opcje widżetu Terminarz"));

    expect((await screen.findAllByRole("menuitemradio")).map((option) => option.textContent)).toEqual(["Mały", "Średni", "Duży"]);
    await user.click(screen.getByRole("menuitem", { name: "Usuń z dashboardu" }));
    expect(await screen.findByText("Usunięto: Terminarz")).toBeInTheDocument();
  });
});
